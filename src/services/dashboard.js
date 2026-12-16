
'use strict';

const mongoose = require('mongoose');

const {
    Order,
    Payment,
    User,
    Product,
    Inventory,
    SupportTicket,
    Conversation
} = require('../models');

const {
    ROLES,
    ORDER_STATUS
} = require('../constants');

const {
    BadRequestError,
    ForbiddenError
} = require('../errors');

const {
    getCacheClient
} = require('../database/redis/clients');

const {
    CACHE_KEYS
} = require('../constants');

const {
    getVietnamDayRange
} = require('../utils/date');

const {
    createLogger
} = require('../utils/logger');

const logger = createLogger('dashboard-service');

const CACHE_TTL = 60;

const MAX_RANGE_DAYS = 366;

const DAY_MS = 24 * 60 * 60 * 1000;

class DashboardService {

    // ==========================
    // HELPERS
    // ==========================

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền xem thống kê'
            );
        }
    }

    getDateRange(query = {}) {
        const today = getVietnamDayRange(
            new Date()
        );

        const fromDate = query.fromDate
            ? new Date(query.fromDate)
            : today.start;

        const toDate = query.toDate
            ? new Date(query.toDate)
            : today.endExclusive;

        if (
            Number.isNaN(fromDate.getTime()) ||
            Number.isNaN(toDate.getTime()) ||
            fromDate >= toDate ||
            toDate - fromDate >
                MAX_RANGE_DAYS * DAY_MS
        ) {
            throw new BadRequestError(
                'Khoảng thời gian thống kê không hợp lệ'
            );
        }

        return {
            fromDate,
            toDate
        };
    }

    getStoreFilter(query = {}) {
        if (!query.storeId) {
            return {};
        }

        if (!mongoose.isObjectIdOrHexString(
            query.storeId
        )) {
            throw new BadRequestError(
                'Mã cửa hàng không hợp lệ'
            );
        }

        return {
            storeId: new mongoose.Types.ObjectId(
                String(query.storeId)
            )
        };
    }

    async getCache(key) {
        try {
            const redis = getCacheClient();

            if (!redis || redis.status !== 'ready') {
                return null;
            }

            const value = await redis.get(key);

            return value
                ? JSON.parse(value)
                : null;

        } catch {
            return null;
        }
    }

    async setCache(key, data) {
        try {
            const redis = getCacheClient();

            if (redis?.status === 'ready') {
                await redis.set(
                    key,
                    JSON.stringify(data),
                    'EX',
                    CACHE_TTL
                );
            }

        } catch {
            logger.warn(
                'Dashboard cache unavailable'
            );
        }
    }

    // ==========================
    // PAYMENT REVENUE PIPELINE
    // ==========================

    buildPaymentPipeline(
        range,
        storeFilter = {}
    ) {
        const pipeline = [
            {
                $match: {
                    status: 'SUCCESS',

                    processedAt: {
                        $gte: range.fromDate,

                        $lt: range.toDate
                    }
                }
            }
        ];

        if (storeFilter.storeId) {
            pipeline.push(
                {
                    $lookup: {
                        from: Order.collection.name,

                        localField: 'orderId',

                        foreignField: '_id',

                        as: 'order'
                    }
                },
                {
                    $unwind: '$order'
                },
                {
                    $match: {
                        'order.storeId':
                            storeFilter.storeId
                    }
                }
            );
        }

        return pipeline;
    }

    // ==========================
    // DASHBOARD OVERVIEW
    // ==========================

    async getOverview(query = {}, actor) {
        this.assertManager(actor);

        const range = this.getDateRange(query);

        const storeFilter =
            this.getStoreFilter(query);

        const cacheKey = CACHE_KEYS.dashboard(
            actor.id,
            {
                type: 'overview',

                storeId: query.storeId || null,

                fromDate:
                    range.fromDate.toISOString(),

                toDate:
                    range.toDate.toISOString()
            }
        );

        const cached = await this.getCache(
            cacheKey
        );

        if (cached) {
            return cached;
        }

        const orderFilter = {
            ...storeFilter,

            createdAt: {
                $gte: range.fromDate,

                $lt: range.toDate
            }
        };

        const [
            orderStats,
            paymentStats,
            newCustomers,
            totalProducts,
            lowStockCount,
            openTickets,
            waitingConversations
        ] = await Promise.all([

            Order.aggregate([
                {
                    $match: orderFilter
                },
                {
                    $group: {
                        _id: '$status',

                        count: { $sum: 1 },

                        orderValue: {
                            $sum: '$totalAmount'
                        }
                    }
                }
            ]),

            Payment.aggregate([
                ...this.buildPaymentPipeline(
                    range,
                    storeFilter
                ),
                {
                    $group: {
                        _id: '$type',

                        amount: {
                            $sum: '$amount'
                        },

                        count: {
                            $sum: 1
                        }
                    }
                }
            ]),

            User.countDocuments({
                role: ROLES.CUSTOMER,

                createdAt: {
                    $gte: range.fromDate,

                    $lt: range.toDate
                }
            }),

            Product.countDocuments({
                status: 'ACTIVE',

                deletedAt: null
            }),

            Inventory.countDocuments({
                ...storeFilter,

                $expr: {
                    $lte: [
                        {
                            $subtract: [
                                '$quantity',

                                '$reservedQuantity'
                            ]
                        },

                        '$lowStockThreshold'
                    ]
                }
            }),

            SupportTicket.countDocuments({
                status: {
                    $in: [
                        'OPEN',
                        'IN_PROGRESS',
                        'WAITING_CUSTOMER'
                    ]
                }
            }),

            Conversation.countDocuments({
                status: 'WAITING'
            })
        ]);

        const ordersByStatus = {};

        let totalOrders = 0;

        for (const item of orderStats) {
            ordersByStatus[item._id] = item.count;

            totalOrders += item.count;
        }

        const receivedAmount =
            paymentStats.find(
                item => item._id === 'PAYMENT'
            )?.amount || 0;

        const refundedAmount =
            paymentStats.find(
                item => item._id === 'REFUND'
            )?.amount || 0;

        const completedOrders =
            ordersByStatus[
                ORDER_STATUS.COMPLETED
            ] || 0;

        const cancelledOrders =
            ordersByStatus[
                ORDER_STATUS.CANCELLED
            ] || 0;

        const result = {
            period: {
                fromDate: range.fromDate,

                toDate: range.toDate
            },

            revenue: {
                receivedAmount,

                refundedAmount,

                netRevenue:
                    receivedAmount - refundedAmount,

                currency: 'VND'
            },

            orders: {
                total: totalOrders,

                completed: completedOrders,

                cancelled: cancelledOrders,

                byStatus: ordersByStatus,

                completionRate:
                    totalOrders > 0
                        ? Number(
                            (
                                completedOrders /
                                totalOrders * 100
                            ).toFixed(2)
                        )
                        : 0
            },

            inventory: {
                lowStockCount
            },

            globalMetrics: {
                newCustomers,

                totalProducts,

                openTickets,

                waitingConversations
            },

            generatedAt: new Date()
        };

        await this.setCache(
            cacheKey,
            result
        );

        return result;
    }

    // ==========================
    // REVENUE CHART
    // ==========================

    async getRevenueChart(query = {}, actor) {
        this.assertManager(actor);

        const range = this.getDateRange(query);

        const storeFilter =
            this.getStoreFilter(query);

        const groupBy =
            query.groupBy || 'day';

        const formats = {
            day: '%Y-%m-%d',

            month: '%Y-%m'
        };

        if (!formats[groupBy]) {
            throw new BadRequestError(
                'Kiểu thống kê không hợp lệ'
            );
        }

        const cacheKey = CACHE_KEYS.dashboard(
            actor.id,
            {
                type: 'revenue-chart',

                groupBy,

                storeId: query.storeId || null,

                fromDate:
                    range.fromDate.toISOString(),

                toDate:
                    range.toDate.toISOString()
            }
        );

        const cached = await this.getCache(
            cacheKey
        );

        if (cached) {
            return cached;
        }

        const items = await Payment.aggregate([
            ...this.buildPaymentPipeline(
                range,
                storeFilter
            ),
            {
                $group: {
                    _id: {
                        $dateToString: {
                            format: formats[groupBy],

                            date: '$processedAt',

                            timezone:
                                'Asia/Ho_Chi_Minh'
                        }
                    },

                    receivedAmount: {
                        $sum: {
                            $cond: [
                                {
                                    $eq: [
                                        '$type',
                                        'PAYMENT'
                                    ]
                                },

                                '$amount',

                                0
                            ]
                        }
                    },

                    refundedAmount: {
                        $sum: {
                            $cond: [
                                {
                                    $eq: [
                                        '$type',
                                        'REFUND'
                                    ]
                                },

                                '$amount',

                                0
                            ]
                        }
                    }
                }
            },
            {
                $project: {
                    _id: 0,

                    date: '$_id',

                    receivedAmount: 1,

                    refundedAmount: 1,

                    netRevenue: {
                        $subtract: [
                            '$receivedAmount',

                            '$refundedAmount'
                        ]
                    }
                }
            },
            {
                $sort: {
                    date: 1
                }
            }
        ]);

        const result = {
            groupBy,

            currency: 'VND',

            items
        };

        await this.setCache(
            cacheKey,
            result
        );

        return result;
    }

    // ==========================
    // TOP SELLING PRODUCTS
    // ==========================

    async getTopProducts(query = {}, actor) {
        this.assertManager(actor);

        const range = this.getDateRange(query);

        const storeFilter =
            this.getStoreFilter(query);

        const limit = query.limit ?? 10;

        if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 50
        ) {
            throw new BadRequestError(
                'Giới hạn sản phẩm không hợp lệ'
            );
        }

        return Order.aggregate([
            {
                $match: {
                    ...storeFilter,

                    status: ORDER_STATUS.COMPLETED,

                    completedAt: {
                        $gte: range.fromDate,

                        $lt: range.toDate
                    }
                }
            },
            {
                $unwind: '$items'
            },
            {
                $group: {
                    _id: '$items.productId',

                    productName: {
                        $first: '$items.productName'
                    },

                    image: {
                        $first: '$items.image'
                    },

                    soldQuantity: {
                        $sum: '$items.quantity'
                    },

                    grossProductValue: {
                        $sum: '$items.subtotal'
                    }
                }
            },
            {
                $sort: {
                    soldQuantity: -1,

                    _id: 1
                }
            },
            {
                $limit: limit
            },
            {
                $project: {
                    _id: 0,

                    productId: '$_id',

                    productName: 1,

                    image: 1,

                    soldQuantity: 1,

                    grossProductValue: 1
                }
            }
        ]);
    }

    // ==========================
    // LOW STOCK PRODUCTS
    // ==========================

    async getLowStockProducts(query = {}, actor) {
        this.assertManager(actor);

        const storeFilter =
            this.getStoreFilter(query);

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

        const filter = {
            ...storeFilter,

            $expr: {
                $lte: [
                    {
                        $subtract: [
                            '$quantity',

                            '$reservedQuantity'
                        ]
                    },

                    '$lowStockThreshold'
                ]
            }
        };

        const [items, total] = await Promise.all([
            Inventory.find(filter)
                .sort({
                    quantity: 1,

                    _id: 1
                })
                .skip(skip)
                .limit(limit)
                .populate(
                    'productId',
                    'name thumbnail'
                )
                .populate(
                    'variantId',
                    'name sku'
                )
                .populate(
                    'storeId',
                    'name storeCode'
                )
                .lean()
                .exec(),

            Inventory.countDocuments(filter)
        ]);

        return {
            items: items.map(item => ({
                ...item,

                availableQuantity:
                    item.quantity -
                    item.reservedQuantity
            })),

            pagination: {
                page,
                limit,
                total,

                totalPages: Math.ceil(total / limit)
            }
        };
    }

    // ==========================
    // CUSTOMER STATISTICS
    // ==========================

    async getCustomerStatistics(
        query = {},
        actor
    ) {
        this.assertManager(actor);

        const range = this.getDateRange(query);

        const [
            totalCustomers,
            activeCustomers,
            newCustomers
        ] = await Promise.all([

            User.countDocuments({
                role: ROLES.CUSTOMER,

                deletedAt: null
            }),

            User.countDocuments({
                role: ROLES.CUSTOMER,

                status: 'ACTIVE',

                deletedAt: null
            }),

            User.countDocuments({
                role: ROLES.CUSTOMER,

                createdAt: {
                    $gte: range.fromDate,

                    $lt: range.toDate
                }
            })
        ]);

        return {
            totalCustomers,

            activeCustomers,

            newCustomers
        };
    }
}

module.exports = new DashboardService();
