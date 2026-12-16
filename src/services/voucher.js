'use strict';

const mongoose = require('mongoose');

const {
    Voucher,
    VoucherUsage,
    Product,
    ProductVariant
} = require('../models');

const {
    ROLES,
    PRODUCT_STATUS,
    ERROR_CODES,
    VOUCHER_USAGE_STATUS
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ConflictError,
    ForbiddenError
} = require('../errors');

const {
    calculateSubtotal,
    calculatePercentageDiscount,
    calculateFixedDiscount,
    sumAmounts
} = require('../utils/currency');

const DISCOUNT_TYPES = Object.freeze({
    PERCENTAGE: 'PERCENTAGE',

    FIXED_AMOUNT: 'FIXED_AMOUNT',

    FREE_SHIPPING: 'FREE_SHIPPING'
});

class VoucherService {

    // ==========================
    // HELPERS
    // ==========================

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền quản lý voucher'
            );
        }
    }

    normalizeCode(code) {
        if (typeof code !== 'string') {
            throw new BadRequestError(
                'Mã giảm giá không hợp lệ'
            );
        }

        const normalized =
            code.trim().toUpperCase();

        if (
            !normalized ||
            normalized.length > 50
        ) {
            throw new BadRequestError(
                'Mã giảm giá không hợp lệ'
            );
        }

        return normalized;
    }

    assertValidVoucher(voucher) {
        if (!voucher) {
            throw new NotFoundError(
                'Không tìm thấy mã giảm giá',
                ERROR_CODES.VOUCHER_NOT_FOUND
            );
        }

        if (!voucher.isActive) {
            throw new BadRequestError(
                'Mã giảm giá đã ngừng hoạt động',
                ERROR_CODES.VOUCHER_INACTIVE
            );
        }

        const now = Date.now();

        if (new Date(voucher.startAt).getTime() > now) {
            throw new BadRequestError(
                'Mã giảm giá chưa đến thời gian sử dụng',
                ERROR_CODES.VOUCHER_NOT_STARTED
            );
        }

        if (new Date(voucher.endAt).getTime() <= now) {
            throw new BadRequestError(
                'Mã giảm giá đã hết hạn',
                ERROR_CODES.VOUCHER_EXPIRED
            );
        }

        if (
            voucher.usageLimit != null &&
            voucher.usedCount >= voucher.usageLimit
        ) {
            throw new ConflictError(
                'Mã giảm giá đã hết lượt sử dụng',
                ERROR_CODES.VOUCHER_USAGE_LIMIT
            );
        }
    }

    // ==========================
    // LOAD CURRENT PRODUCT PRICES
    // ==========================

    async loadPricedItems(items, session = null) {
        if (
            !Array.isArray(items) ||
            !items.length ||
            items.length > 100
        ) {
            throw new BadRequestError(
                'Danh sách sản phẩm không hợp lệ'
            );
        }

        const productIds = [
            ...new Set(
                items.map(item =>
                    String(item.productId)
                )
            )
        ];

        const variantIds = [
            ...new Set(
                items.map(item =>
                    String(item.variantId)
                )
            )
        ];

        const productQuery = Product.find({
            _id: { $in: productIds },

            status: PRODUCT_STATUS.ACTIVE,

            deletedAt: null
        })
            .select('_id categoryId')
            .session(session)
            .lean();

        const variantQuery = ProductVariant.find({
            _id: { $in: variantIds },

            isActive: true
        })
            .select('_id productId price')
            .session(session)
            .lean();

        let products;
        let variants;

        // Khong chay Promise.all trong transaction.
        if (session) {
            products = await productQuery.exec();

            variants = await variantQuery.exec();
        } else {
            [products, variants] =
                await Promise.all([
                    productQuery.exec(),
                    variantQuery.exec()
                ]);
        }

        const productMap = new Map(
            products.map(product => [
                String(product._id),
                product
            ])
        );

        const variantMap = new Map(
            variants.map(variant => [
                String(variant._id),
                variant
            ])
        );

        const seenVariants = new Set();

        return items.map(item => {
            const product = productMap.get(
                String(item.productId)
            );

            const variant = variantMap.get(
                String(item.variantId)
            );

            if (
                !product ||
                !variant ||
                String(variant.productId) !==
                String(product._id)
            ) {
                throw new BadRequestError(
                    'Sản phẩm không còn khả dụng'
                );
            }

            const variantKey = String(variant._id);

            if (seenVariants.has(variantKey)) {
                throw new BadRequestError(
                    'Danh sách biến thể bị trùng'
                );
            }

            seenVariants.add(variantKey);

            if (
                !Number.isSafeInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 999
            ) {
                throw new BadRequestError(
                    'Số lượng sản phẩm không hợp lệ'
                );
            }

            return {
                productId: product._id,

                categoryId: product.categoryId,

                variantId: variant._id,

                quantity: item.quantity,

                unitPrice: variant.price,

                subtotal: calculateSubtotal(
                    variant.price,
                    item.quantity
                )
            };
        });
    }

    // ==========================
    // CHECK USER USAGE
    // ==========================

    async checkUserUsage(
        voucher,
        userId,
        session = null
    ) {
        if (voucher.usageLimitPerUser == null) {
            return;
        }

        const count =
            await VoucherUsage.countDocuments({
                voucherId: voucher._id,

                userId,

                status: {
                    $in: [
                        VOUCHER_USAGE_STATUS.RESERVED,
                        VOUCHER_USAGE_STATUS.USED
                    ]
                }
            })
                .session(session)
                .exec();

        if (count >= voucher.usageLimitPerUser) {
            throw new ConflictError(
                'Bạn đã sử dụng hết lượt của mã giảm giá này',
                ERROR_CODES.VOUCHER_USER_LIMIT
            );
        }
    }

    // ==========================
    // FILTER APPLICABLE PRODUCTS
    // ==========================

    getApplicableItems(voucher, items) {
        const productIds = new Set(
            (voucher.applicableProducts || [])
                .map(String)
        );

        const categoryIds = new Set(
            (voucher.applicableCategories || [])
                .map(String)
        );

        if (
            !productIds.size &&
            !categoryIds.size
        ) {
            return items;
        }

        return items.filter(
            item =>
                productIds.has(
                    String(item.productId)
                ) ||

                categoryIds.has(
                    String(item.categoryId)
                )
        );
    }

    // ==========================
    // CALCULATE DISCOUNT
    // ==========================

    calculateDiscount(
        voucher,
        items,
        shippingFee = 0
    ) {
        if (
            !Number.isSafeInteger(shippingFee) ||
            shippingFee < 0
        ) {
            throw new BadRequestError(
                'Phí vận chuyển không hợp lệ'
            );
        }

        const subtotal = sumAmounts(
            items.map(item => item.subtotal)
        );

        if (
            subtotal <
            (voucher.minOrderAmount || 0)
        ) {
            throw new BadRequestError(
                'Đơn hàng chưa đạt giá trị tối thiểu',
                ERROR_CODES.VOUCHER_MIN_ORDER
            );
        }

        const applicableItems =
            this.getApplicableItems(
                voucher,
                items
            );

        if (!applicableItems.length) {
            throw new BadRequestError(
                'Mã giảm giá không áp dụng cho các sản phẩm đã chọn',
                ERROR_CODES.VOUCHER_NOT_APPLICABLE
            );
        }

        const applicableSubtotal = sumAmounts(
            applicableItems.map(
                item => item.subtotal
            )
        );

        let productDiscount = 0;
        let shippingDiscount = 0;

        switch (voucher.discountType) {
            case DISCOUNT_TYPES.PERCENTAGE:
                productDiscount =
                    calculatePercentageDiscount(
                        applicableSubtotal,

                        voucher.discountValue,

                        voucher.maxDiscountAmount ?? null
                    );
                break;

            case DISCOUNT_TYPES.FIXED_AMOUNT:
                productDiscount =
                    calculateFixedDiscount(
                        applicableSubtotal,

                        voucher.discountValue
                    );
                break;

            case DISCOUNT_TYPES.FREE_SHIPPING:
                shippingDiscount = Math.min(
                    shippingFee,

                    voucher.discountValue
                );
                break;

            default:
                throw new BadRequestError(
                    'Loại mã giảm giá không hợp lệ'
                );
        }

        if (voucher.maxDiscountAmount != null) {
            productDiscount = Math.min(
                productDiscount,
                voucher.maxDiscountAmount
            );

            shippingDiscount = Math.min(
                shippingDiscount,
                voucher.maxDiscountAmount
            );
        }

        const discountAmount = sumAmounts([
            productDiscount,
            shippingDiscount
        ]);

        const totalAmount = sumAmounts([
            subtotal - productDiscount,

            shippingFee - shippingDiscount
        ]);

        return {
            voucherId: String(voucher._id),

            code: voucher.code,

            name: voucher.name,

            discountType: voucher.discountType,

            subtotal,

            applicableSubtotal,

            productDiscount,

            shippingDiscount,

            discountAmount,

            shippingFee,

            totalAmount,

            currency: 'VND'
        };
    }

    // ==========================
    // PREVIEW VOUCHER
    // ==========================

    async preview(
        code,
        userId,
        items,
        shippingFee = 0,
        options = {}
    ) {
        const session = options.session || null;

        const voucher = await Voucher.findOne({
            code: this.normalizeCode(code)
        })
            .session(session)
            .lean()
            .exec();

        this.assertValidVoucher(voucher);

        await this.checkUserUsage(
            voucher,
            userId,
            session
        );

        const pricedItems =
            await this.loadPricedItems(
                items,
                session
            );

        return this.calculateDiscount(
            voucher,
            pricedItems,
            shippingFee
        );
    }

    // ==========================
    // RESERVE VOUCHER
    // ==========================

    async reserveVoucher(data, options = {}) {
        const session = options.session;

        if (
            !session ||
            !session.inTransaction() ||
            !data.orderId
        ) {
            throw new Error(
                'Order ID and active transaction are required'
            );
        }

        const voucher = await Voucher.findOne({
            code: this.normalizeCode(data.code)
        })
            .session(session)
            .lean()
            .exec();

        if (!voucher) {
            throw new NotFoundError(
                'Không tìm thấy mã giảm giá',
                ERROR_CODES.VOUCHER_NOT_FOUND
            );
        }

        const existing =
            await VoucherUsage.findOne({
                voucherId: voucher._id,

                orderId: data.orderId
            })
                .session(session)
                .lean()
                .exec();

        if (existing) {
            if (
                String(existing.userId) !==
                String(data.userId) ||

                existing.status ===
                VOUCHER_USAGE_STATUS.CANCELLED
            ) {
                throw new ConflictError(
                    'Lượt sử dụng voucher không hợp lệ'
                );
            }

            return {
                duplicated: true,

                voucherId: String(voucher._id),

                code: voucher.code,

                discountAmount:
                    existing.discountAmount
            };
        }

        this.assertValidVoucher(voucher);

        await this.checkUserUsage(
            voucher,
            data.userId,
            session
        );

        const items = await this.loadPricedItems(
            data.items,
            session
        );

        const discount = this.calculateDiscount(
            voucher,
            items,
            data.shippingFee || 0
        );

        const now = new Date();

        const filter = {
            _id: voucher._id,

            isActive: true,

            startAt: { $lte: now },

            endAt: { $gt: now },

            usedCount: voucher.usedCount
        };

        if (voucher.usageLimit != null) {
            filter.usedCount = {
                $eq: voucher.usedCount,

                $lt: voucher.usageLimit
            };
        }

        const update = await Voucher.updateOne(
            filter,
            {
                $inc: {
                    usedCount: 1
                }
            },
            { session }
        );

        if (update.modifiedCount !== 1) {
            throw new ConflictError(
                'Mã giảm giá vừa thay đổi hoặc đã hết lượt',
                ERROR_CODES.VOUCHER_USAGE_LIMIT
            );
        }

        const usage = new VoucherUsage({
            voucherId: voucher._id,

            userId: data.userId,

            orderId: data.orderId,

            discountAmount:
                discount.discountAmount,

            status:
                VOUCHER_USAGE_STATUS.RESERVED
        });

        await usage.save({ session });

        return {
            ...discount,

            usageId: String(usage._id),

            duplicated: false
        };
    }

    // ==========================
    // CONFIRM VOUCHER
    // ==========================

    async confirmVoucher(
        voucherId,
        orderId,
        options = {}
    ) {
        const session = options.session;

        if (!session || !session.inTransaction()) {
            throw new Error(
                'Active transaction is required'
            );
        }

        const result =
            await VoucherUsage.updateOne(
                {
                    voucherId,
                    orderId,

                    status:
                        VOUCHER_USAGE_STATUS.RESERVED
                },
                {
                    $set: {
                        status:
                            VOUCHER_USAGE_STATUS.USED,

                        usedAt: new Date()
                    }
                },
                { session }
            );

        return {
            confirmed: result.modifiedCount === 1
        };
    }

    // ==========================
    // RELEASE VOUCHER
    // ==========================

    async releaseVoucher(
        voucherId,
        orderId,
        options = {}
    ) {
        const session = options.session;

        if (!session || !session.inTransaction()) {
            throw new Error(
                'Active transaction is required'
            );
        }

        const usage =
            await VoucherUsage.findOneAndUpdate(
                {
                    voucherId,
                    orderId,

                    status:
                        VOUCHER_USAGE_STATUS.RESERVED
                },
                {
                    $set: {
                        status:
                            VOUCHER_USAGE_STATUS.CANCELLED,

                        cancelledAt: new Date()
                    }
                },
                {
                    new: true,
                    session
                }
            );

        if (!usage) {
            return {
                released: false
            };
        }

        const result = await Voucher.updateOne(
            {
                _id: voucherId,

                usedCount: { $gt: 0 }
            },
            {
                $inc: {
                    usedCount: -1
                }
            },
            { session }
        );

        if (result.modifiedCount !== 1) {
            throw new ConflictError(
                'Dữ liệu lượt sử dụng voucher không hợp lệ'
            );
        }

        return {
            released: true
        };
    }

    // ==========================
    // CREATE VOUCHER
    // ==========================

    async createVoucher(data, actor) {
        this.assertManager(actor);

        try {
            const voucher = new Voucher({
                code: this.normalizeCode(data.code),

                name: data.name,

                description: data.description,

                discountType: data.discountType,

                discountValue: data.discountValue,

                maxDiscountAmount:
                    data.maxDiscountAmount,

                minOrderAmount:
                    data.minOrderAmount,

                usageLimit: data.usageLimit,

                usageLimitPerUser:
                    data.usageLimitPerUser,

                applicableProducts:
                    data.applicableProducts || [],

                applicableCategories:
                    data.applicableCategories || [],

                startAt: data.startAt,

                endAt: data.endAt,

                isActive: data.isActive ?? true,

                usedCount: 0,

                createdBy: actor.id
            });

            await voucher.save();

            return voucher.toObject();

        } catch (error) {
            if (error.code === 11000) {
                throw new ConflictError(
                    'Mã giảm giá đã tồn tại'
                );
            }

            throw error;
        }
    }

    // ==========================
    // UPDATE VOUCHER
    // ==========================

    async updateVoucher(voucherId, data, actor) {
        this.assertManager(actor);

        return mongoose.connection.transaction(
            async session => {
                const voucher =
                    await Voucher.findById(voucherId)
                        .session(session)
                        .exec();

                if (!voucher) {
                    throw new NotFoundError(
                        'Không tìm thấy mã giảm giá',
                        ERROR_CODES.VOUCHER_NOT_FOUND
                    );
                }

                const fields = [
                    'name',
                    'description',
                    'discountType',
                    'discountValue',
                    'maxDiscountAmount',
                    'minOrderAmount',
                    'usageLimit',
                    'usageLimitPerUser',
                    'applicableProducts',
                    'applicableCategories',
                    'startAt',
                    'endAt',
                    'isActive'
                ];

                for (const field of fields) {
                    if (data[field] !== undefined) {
                        voucher[field] = data[field];
                    }
                }

                if (
                    voucher.usageLimit != null &&
                    voucher.usageLimit <
                    voucher.usedCount
                ) {
                    throw new BadRequestError(
                        'Giới hạn mới nhỏ hơn số lượt đã sử dụng'
                    );
                }

                await voucher.save({ session });

                return voucher.toObject();
            }
        );
    }

    // ==========================
    // DISABLE VOUCHER
    // ==========================

    async deleteVoucher(voucherId, actor) {
        this.assertManager(actor);

        const voucher =
            await Voucher.findByIdAndUpdate(
                voucherId,
                {
                    $set: {
                        isActive: false
                    }
                },
                { new: true }
            );

        if (!voucher) {
            throw new NotFoundError(
                'Không tìm thấy mã giảm giá',
                ERROR_CODES.VOUCHER_NOT_FOUND
            );
        }

        return {
            disabled: true,

            voucherId: String(voucherId)
        };
    }

    // ==========================
    // GET AVAILABLE VOUCHERS
    // ==========================

    async getAvailableVouchers() {
        const now = new Date();

        return Voucher.find({
            isActive: true,

            startAt: { $lte: now },

            endAt: { $gt: now },

            $or: [
                { usageLimit: null },

                {
                    $expr: {
                        $lt: [
                            '$usedCount',
                            '$usageLimit'
                        ]
                    }
                }
            ]
        })
            .select(
                'code name description discountType discountValue maxDiscountAmount minOrderAmount startAt endAt applicableProducts applicableCategories'
            )
            .sort({ endAt: 1, _id: 1 })
            .limit(100)
            .lean()
            .exec();
    }

    async getVouchers(query = {}, actor) {
        const voucherRepository = require(
            '../repositories/voucher'
        );

        const {
            ForbiddenError
        } = require('../errors');

        const {
            ROLES,
            ERROR_CODES
        } = require('../constants');

        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền quản lý voucher',
                ERROR_CODES.PERMISSION_DENIED
            );
        }

        return voucherRepository.findVouchers(query);
    }

}

module.exports = new VoucherService();