'use strict';

const BaseRepository = require('./base');

const {
    Review,
    Favorite
} = require('../models');

const {
    REVIEW_STATUS
} = require('../constants');

const {
    toObjectId
} = require('../utils/objectId');

class ReviewRepository extends BaseRepository {
    constructor() {
        super(Review);

        this.favoriteRepository =
            new BaseRepository(Favorite);
    }

    async findExistingReview(
        userId,
        productId,
        orderId,
        options = {}
    ) {
        return this.findOne(
            {
                userId,
                productId,
                orderId
            },
            options
        );
    }

    async findUserReview(
        reviewId,
        userId,
        options = {}
    ) {
        return this.findOne(
            {
                _id: reviewId,
                userId
            },
            options
        );
    }

    async createReview(
        data,
        options = {}
    ) {
        return this.create(
            {
                userId: data.userId,

                productId: data.productId,

                orderId: data.orderId,

                rating: data.rating,

                comment: data.comment,

                images: data.images || [],

                status: REVIEW_STATUS.PENDING
            },
            options
        );
    }

    async findProductReviews(
        productId,
        query = {},
        options = {}
    ) {
        const filter = {
            productId,

            status: REVIEW_STATUS.APPROVED
        };

        if (query.rating !== undefined) {
            filter.rating = query.rating;
        }

        return this.paginate(
            filter,
            {
                ...options,

                page: query.page ?? 1,

                limit: query.limit ?? 20,

                select:
                    '_id userId productId rating ' +
                    'comment images reply createdAt',

                populate: {
                    path: 'userId',

                    select: 'fullName avatar'
                },

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    async findUserReviews(
        userId,
        options = {}
    ) {
        return this.paginate(
            { userId },
            {
                ...options,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    async updateUserReview(
        reviewId,
        userId,
        data,
        options = {}
    ) {
        const update = {
            status: REVIEW_STATUS.PENDING
        };

        for (const field of [
            'rating',
            'comment',
            'images'
        ]) {
            if (data[field] !== undefined) {
                update[field] = data[field];
            }
        }

        return this.updateOne(
            {
                _id: reviewId,
                userId,

                status: {
                    $in: [
                        REVIEW_STATUS.PENDING,
                        REVIEW_STATUS.APPROVED,
                        REVIEW_STATUS.REJECTED
                    ]
                }
            },
            {
                $set: update
            },
            options
        );
    }

    async updateReviewStatus(
        reviewId,
        expectedStatus,
        newStatus,
        options = {}
    ) {
        return this.updateOne(
            {
                _id: reviewId,

                status: expectedStatus
            },
            {
                $set: {
                    status: newStatus
                }
            },
            options
        );
    }

    async replyToReview(
        reviewId,
        staffId,
        content,
        options = {}
    ) {
        return this.updateOne(
            {
                _id: reviewId,

                status: REVIEW_STATUS.APPROVED
            },
            {
                $set: {
                    reply: {
                        content,

                        repliedBy: staffId,

                        repliedAt: new Date()
                    }
                }
            },
            options
        );
    }

    async calculateProductRating(
        productId,
        options = {}
    ) {
        const result = await this.aggregate(
            [
                {
                    $match: {
                        productId:
                            toObjectId(productId),

                        status:
                            REVIEW_STATUS.APPROVED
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
            ],
            options
        );

        return {
            averageRating: result.length
                ? Number(
                    result[0]
                        .averageRating
                        .toFixed(2)
                )
                : 0,

            reviewCount:
                result[0]?.reviewCount ?? 0
        };
    }

    async getRatingDistribution(
        productId,
        options = {}
    ) {
        const result = await this.aggregate(
            [
                {
                    $match: {
                        productId:
                            toObjectId(productId),

                        status:
                            REVIEW_STATUS.APPROVED
                    }
                },

                {
                    $group: {
                        _id: '$rating',

                        count: {
                            $sum: 1
                        }
                    }
                }
            ],
            options
        );

        const distribution = {
            1: 0,
            2: 0,
            3: 0,
            4: 0,
            5: 0
        };

        for (const item of result) {
            distribution[item._id] =
                item.count;
        }

        return distribution;
    }

    async findReviews(
        query = {},
        options = {}
    ) {
        const filter = {};

        for (const field of [
            'productId',
            'userId',
            'status',
            'rating'
        ]) {
            if (query[field] !== undefined) {
                filter[field] = query[field];
            }
        }

        return this.paginate(
            filter,
            {
                ...options,

                page: query.page ?? 1,

                limit: query.limit ?? 20,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    // ==========================
    // FAVORITES
    // ==========================

    async addFavorite(
        userId,
        productId,
        options = {}
    ) {
        return Favorite.findOneAndUpdate(
            {
                userId,
                productId
            },
            {
                $setOnInsert: {
                    userId,
                    productId
                }
            },
            {
                new: true,

                upsert: true,

                runValidators: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async removeFavorite(
        userId,
        productId,
        options = {}
    ) {
        return this.favoriteRepository.deleteOne(
            {
                userId,
                productId
            },
            options
        );
    }

    async isFavorite(
        userId,
        productId,
        options = {}
    ) {
        return this.favoriteRepository.exists(
            {
                userId,
                productId
            },
            options
        );
    }

    async findFavorites(
        userId,
        options = {}
    ) {
        return this.favoriteRepository.paginate(
            { userId },
            {
                ...options,

                populate: {
                    path: 'productId',

                    match: {
                        status: 'ACTIVE',
                        deletedAt: null
                    },

                    select:
                        'name slug thumbnail price ' +
                        'originalPrice averageRating'
                },

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }
}

module.exports = new ReviewRepository();