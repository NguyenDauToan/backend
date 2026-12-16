
'use strict';

const mongoose = require('mongoose');

const {
    Review,
    Favorite,
    Product,
    Order
} = require('../models');

const {
    ROLES,
    ERROR_CODES,
    ORDER_STATUS,
    REVIEW_STATUS
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ForbiddenError,
    ConflictError
} = require('../errors');

const cache = require('../cache');

class ReviewService {

    // ==========================
    // HELPERS
    // ==========================

    assertCustomer(actor) {
        if (!actor || actor.role !== ROLES.CUSTOMER) {
            throw new ForbiddenError();
        }
    }

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError();
        }
    }

    assertStaff(actor) {
        if (!actor || ![
            ROLES.MANAGER,
            ROLES.SUPPORT
        ].includes(actor.role)) {
            throw new ForbiddenError();
        }
    }

    getPagination(query = {}) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 20;
        const skip = (page - 1) * limit;

        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100 ||
            skip > 10000
        ) {
            throw new BadRequestError(
                'Phân trang không hợp lệ'
            );
        }

        return { page, limit, skip };
    }

    async paginate(model, filter, query, populate) {
        const { page, limit, skip } =
            this.getPagination(query);

        let cursor = model.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit);

        if (populate) {
            cursor = cursor.populate(populate);
        }

        const [items, total] = await Promise.all([
            cursor.lean().exec(),

            model.countDocuments(filter)
        ]);

        return {
            items,

            pagination: {
                page,
                limit,
                total,

                totalPages: Math.ceil(total / limit),

                hasNextPage: page * limit < total,

                hasPreviousPage: page > 1
            }
        };
    }

    // ==========================
    // RECALCULATE PRODUCT RATING
    // ==========================

    async recalculateRating(productId, session) {
        const objectId =
            new mongoose.Types.ObjectId(
                String(productId)
            );

        // Serialize concurrent rating updates.
        const product = await Product.updateOne(
            { _id: objectId },
            { $inc: { __v: 1 } },
            { session }
        );

        if (!product.matchedCount) {
            throw new NotFoundError(
                'Không tìm thấy sản phẩm'
            );
        }

        const result = await Review.aggregate([
            {
                $match: {
                    productId: objectId,

                    status: REVIEW_STATUS.APPROVED
                }
            },
            {
                $group: {
                    _id: null,

                    averageRating: {
                        $avg: '$rating'
                    },

                    reviewCount: {
                        $sum: 1
                    }
                }
            }
        ]).session(session);

        const averageRating = Number(
            (result[0]?.averageRating || 0)
                .toFixed(2)
        );

        const reviewCount =
            result[0]?.reviewCount || 0;

        await Product.updateOne(
            { _id: objectId },
            {
                $set: {
                    averageRating,
                    reviewCount
                }
            },
            { session }
        );
        await cache.invalidate('catalog');
        return {
            averageRating,
            reviewCount
        };
    }

    // ==========================
    // CREATE REVIEW
    // ==========================

    async createReview(data, actor) {
        this.assertCustomer(actor);

        try {
            return await mongoose.connection.transaction(
                async session => {
                    const order = await Order.findOne({
                        _id: data.orderId,

                        userId: actor.id,

                        status: ORDER_STATUS.COMPLETED,

                        'items.productId': data.productId
                    })
                        .session(session)
                        .lean()
                        .exec();

                    if (!order) {
                        throw new ForbiddenError(
                            'Bạn chỉ được đánh giá sản phẩm đã mua',
                            ERROR_CODES.REVIEW_NOT_ALLOWED
                        );
                    }

                    const product = await Product.exists({
                        _id: data.productId,

                        deletedAt: null
                    }).session(session);

                    if (!product) {
                        throw new NotFoundError(
                            'Không tìm thấy sản phẩm',
                            ERROR_CODES.PRODUCT_NOT_FOUND
                        );
                    }

                    const review = new Review({
                        userId: actor.id,

                        productId: data.productId,

                        orderId: data.orderId,

                        rating: data.rating,

                        comment: data.comment,

                        images: data.images || [],

                        status: REVIEW_STATUS.PENDING
                    });

                    await review.save({ session });

                    return review.toObject();
                }
            );

        } catch (error) {
            if (error.code === 11000) {
                throw new ConflictError(
                    'Bạn đã đánh giá sản phẩm trong đơn này',
                    ERROR_CODES.REVIEW_ALREADY_EXISTS
                );
            }

            throw error;
        }
    }

    // ==========================
    // GET PRODUCT REVIEWS
    // ==========================

    async getProductReviews(productId, query = {}) {
        const filter = {
            productId,

            status: REVIEW_STATUS.APPROVED
        };

        if (query.rating) {
            filter.rating = query.rating;
        }

        return this.paginate(
            Review,
            filter,
            query,
            {
                path: 'userId',

                select: 'fullName avatar'
            }
        );
    }

    // ==========================
    // GET MY REVIEWS
    // ==========================

    async getMyReviews(query, actor) {
        this.assertCustomer(actor);

        return this.paginate(
            Review,
            { userId: actor.id },
            query,
            {
                path: 'productId',

                select: 'name thumbnail slug'
            }
        );
    }

    // ==========================
    // UPDATE REVIEW
    // ==========================

    async updateReview(reviewId, data, actor) {
        this.assertCustomer(actor);

        return mongoose.connection.transaction(
            async session => {
                const review = await Review.findOne({
                    _id: reviewId,

                    userId: actor.id
                })
                    .session(session)
                    .exec();

                if (!review) {
                    throw new NotFoundError(
                        'Không tìm thấy đánh giá',
                        ERROR_CODES.REVIEW_NOT_FOUND
                    );
                }

                for (const field of [
                    'rating',
                    'comment',
                    'images'
                ]) {
                    if (data[field] !== undefined) {
                        review[field] = data[field];
                    }
                }

                review.status = REVIEW_STATUS.PENDING;

                await review.save({ session });

                await this.recalculateRating(
                    review.productId,
                    session
                );

                return review.toObject();
            }
        );
    }

    // ==========================
    // DELETE REVIEW
    // ==========================

    async deleteReview(reviewId, actor) {
        this.assertCustomer(actor);

        return mongoose.connection.transaction(
            async session => {
                const review =
                    await Review.findOneAndDelete(
                        {
                            _id: reviewId,

                            userId: actor.id
                        },
                        { session }
                    );

                if (!review) {
                    throw new NotFoundError(
                        'Không tìm thấy đánh giá'
                    );
                }

                await this.recalculateRating(
                    review.productId,
                    session
                );

                return {
                    deleted: true,

                    reviewId: String(reviewId)
                };
            }
        );
    }

    // ==========================
    // MODERATE REVIEW
    // ==========================

    async moderateReview(reviewId, status, actor) {
        this.assertManager(actor);

        if (![
            REVIEW_STATUS.APPROVED,
            REVIEW_STATUS.REJECTED,
            REVIEW_STATUS.HIDDEN
        ].includes(status)) {
            throw new BadRequestError(
                'Trạng thái đánh giá không hợp lệ'
            );
        }

        return mongoose.connection.transaction(
            async session => {
                const review =
                    await Review.findByIdAndUpdate(
                        reviewId,
                        {
                            $set: { status }
                        },
                        {
                            new: true,
                            runValidators: true,
                            session
                        }
                    );

                if (!review) {
                    throw new NotFoundError(
                        'Không tìm thấy đánh giá'
                    );
                }

                await this.recalculateRating(
                    review.productId,
                    session
                );

                return review.toObject();
            }
        );
    }

    // ==========================
    // REPLY TO REVIEW
    // ==========================

    async replyReview(reviewId, data, actor) {
        this.assertStaff(actor);

        const review = await Review.findOneAndUpdate(
            {
                _id: reviewId,

                status: REVIEW_STATUS.APPROVED
            },
            {
                $set: {
                    reply: {
                        content: data.content,

                        repliedBy: actor.id,

                        repliedAt: new Date()
                    }
                }
            },
            {
                new: true,
                runValidators: true
            }
        )
            .lean()
            .exec();

        if (!review) {
            throw new NotFoundError(
                'Không tìm thấy đánh giá đã duyệt'
            );
        }

        return review;
    }

    // ==========================
    // ADMIN REVIEW LIST
    // ==========================

    async getReviews(query = {}, actor) {
        this.assertStaff(actor);

        const filter = {};

        if (query.status) {
            filter.status = query.status;
        }

        if (query.productId) {
            filter.productId = query.productId;
        }

        if (query.rating) {
            filter.rating = query.rating;
        }

        return this.paginate(
            Review,
            filter,
            query,
            [
                {
                    path: 'userId',

                    select: 'fullName avatar'
                },
                {
                    path: 'productId',

                    select: 'name thumbnail'
                }
            ]
        );
    }

    // ==========================
    // ADD FAVORITE
    // ==========================

    async addFavorite(productId, actor) {
        this.assertCustomer(actor);

        const product = await Product.exists({
            _id: productId,

            status: 'ACTIVE',

            deletedAt: null
        });

        if (!product) {
            throw new NotFoundError(
                'Không tìm thấy sản phẩm'
            );
        }

        try {
            await Favorite.updateOne(
                {
                    userId: actor.id,
                    productId
                },
                {
                    $setOnInsert: {
                        userId: actor.id,
                        productId
                    }
                },
                {
                    upsert: true,
                    runValidators: true
                }
            );

        } catch (error) {
            if (error.code !== 11000) {
                throw error;
            }
        }

        return {
            productId: String(productId),

            isFavorite: true
        };
    }

    // ==========================
    // REMOVE FAVORITE
    // ==========================

    async removeFavorite(productId, actor) {
        this.assertCustomer(actor);

        await Favorite.deleteOne({
            userId: actor.id,
            productId
        });

        return {
            productId: String(productId),

            isFavorite: false
        };
    }

    // ==========================
    // CHECK FAVORITE
    // ==========================

    async isFavorite(productId, actor) {
        this.assertCustomer(actor);

        const favorite = await Favorite.exists({
            userId: actor.id,
            productId
        });

        return {
            productId: String(productId),

            isFavorite: Boolean(favorite)
        };
    }

    // ==========================
    // GET FAVORITES
    // ==========================

    async getFavorites(query = {}, actor) {
        this.assertCustomer(actor);

        const { page, limit, skip } =
            this.getPagination(query);

        const pipeline = [
            {
                $match: {
                    userId: new mongoose.Types.ObjectId(
                        String(actor.id)
                    )
                }
            },
            {
                $sort: {
                    createdAt: -1,
                    _id: -1
                }
            },
            {
                $lookup: {
                    from: Product.collection.name,

                    localField: 'productId',

                    foreignField: '_id',

                    as: 'product'
                }
            },
            {
                $unwind: '$product'
            },
            {
                $match: {
                    'product.status': 'ACTIVE',

                    'product.deletedAt': null
                }
            },
            {
                $facet: {
                    items: [
                        { $skip: skip },
                        { $limit: limit },
                        {
                            $project: {
                                productId: 1,

                                createdAt: 1,

                                'product._id': 1,

                                'product.name': 1,

                                'product.slug': 1,

                                'product.thumbnail': 1,

                                'product.price': 1,

                                'product.originalPrice': 1,

                                'product.averageRating': 1
                            }
                        }
                    ],

                    count: [
                        { $count: 'total' }
                    ]
                }
            }
        ];

        const [result] =
            await Favorite.aggregate(pipeline);

        const total =
            result?.count?.[0]?.total || 0;

        return {
            items: result?.items || [],

            pagination: {
                page,
                limit,
                total,

                totalPages: Math.ceil(total / limit)
            }
        };
    }
}

module.exports = new ReviewService();
