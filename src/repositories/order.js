'use strict';

const BaseRepository = require('./base');

const {
    Order
} = require('../models');

const {
    ORDER_STATUS,

    ORDER_PAYMENT_STATUS,

    canTransitionOrder
} = require('../constants');

const {
    escapeRegex
} = require('../utils/sanitize');

const ORDER_LIST_FIELDS = [
    '_id',
    'orderCode',
    'userId',
    'storeId',
    'items',
    'subtotal',
    'discountAmount',
    'shippingFee',
    'totalAmount',
    'currency',
    'paymentMethod',
    'paymentStatus',
    'status',
    'createdAt',
    'updatedAt'
].join(' ');

const STATUS_DATE_FIELDS = Object.freeze({
    CONFIRMED: 'confirmedAt',

    SHIPPING: 'shippedAt',

    DELIVERED: 'deliveredAt',

    COMPLETED: 'completedAt',

    CANCELLED: 'cancelledAt'
});

class OrderRepository extends BaseRepository {
    constructor() {
        super(Order);
    }

    async createOrder(
        data,
        options = {}
    ) {
        return this.create(
            data,
            options
        );
    }

    async findByOrderCode(
        orderCode,
        options = {}
    ) {
        return this.findOne(
            {
                orderCode
            },
            options
        );
    }

    async findByIdempotencyKey(
        userId,
        idempotencyKey,
        options = {}
    ) {
        return this.findOne(
            {
                userId,

                idempotencyKey
            },
            options
        );
    }

    async findCustomerOrder(
        orderId,
        userId,
        options = {}
    ) {
        return this.findOne(
            {
                _id: orderId,

                userId
            },
            options
        );
    }

    async findCustomerOrderByCode(
        orderCode,
        userId,
        options = {}
    ) {
        return this.findOne(
            {
                orderCode,

                userId
            },
            options
        );
    }

    buildOrderFilter(query = {}) {
        const filter = {};

        if (query.status) {
            filter.status = query.status;
        }

        if (query.paymentStatus) {
            filter.paymentStatus =
                query.paymentStatus;
        }

        if (query.storeId) {
            filter.storeId = query.storeId;
        }

        if (query.fromDate || query.toDate) {
            filter.createdAt = {};

            if (query.fromDate) {
                filter.createdAt.$gte =
                    new Date(query.fromDate);
            }

            if (query.toDate) {
                filter.createdAt.$lte =
                    new Date(query.toDate);
            }
        }

        if (query.search?.trim()) {
            const keyword = escapeRegex(
                query.search.trim().slice(0, 100)
            );

            filter.orderCode = {
                $regex: `^${keyword}`,

                $options: 'i'
            };
        }

        return filter;
    }

    buildOrderSort(query = {}) {
        const allowedFields = [
            'createdAt',

            'totalAmount'
        ];

        const field = allowedFields.includes(
            query.sortBy
        ) ? query.sortBy : 'createdAt';

        const direction =
            query.sortOrder === 'asc'
                ? 1
                : -1;

        return {
            [field]: direction,

            _id: direction
        };
    }

    async findCustomerOrders(
        userId,
        query = {},
        options = {}
    ) {
        const filter = {
            ...this.buildOrderFilter(query),

            userId
        };

        return this.paginate(
            filter,
            {
                ...options,

                page: query.page ?? 1,

                limit: query.limit ?? 20,

                select: ORDER_LIST_FIELDS,

                sort: this.buildOrderSort(query)
            }
        );
    }

    async findOrders(
        query = {},
        options = {}
    ) {
        const filter =
            this.buildOrderFilter(query);

        if (query.userId) {
            filter.userId = query.userId;
        }

        return this.paginate(
            filter,
            {
                ...options,

                page: query.page ?? 1,

                limit: query.limit ?? 20,

                select: ORDER_LIST_FIELDS,

                sort: this.buildOrderSort(query)
            }
        );
    }

    async updateStatus(
        orderId,
        expectedStatus,
        newStatus,
        options = {}
    ) {
        if (
            !canTransitionOrder(
                expectedStatus,
                newStatus
            )
        ) {
            throw new Error(
                'Invalid order status transition'
            );
        }

        const update = {
            status: newStatus
        };

        const dateField =
            STATUS_DATE_FIELDS[newStatus];

        if (dateField) {
            update[dateField] = new Date();
        }

        const filter = {
            _id: orderId,

            status: expectedStatus
        };

        if (options.userId) {
            filter.userId = options.userId;
        }

        if (options.storeId) {
            filter.storeId = options.storeId;
        }

        return Order.findOneAndUpdate(
            filter,
            {
                $set: update,

                $inc: {
                    __v: 1
                }
            },
            {
                new: true,

                runValidators: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async cancelOrder(
        orderId,
        expectedStatus,
        reason,
        options = {}
    ) {
        if (
            !canTransitionOrder(
                expectedStatus,
                ORDER_STATUS.CANCELLED
            )
        ) {
            throw new Error(
                'Order cannot be cancelled'
            );
        }

        const filter = {
            _id: orderId,

            status: expectedStatus
        };

        if (options.userId) {
            filter.userId = options.userId;
        }

        if (options.storeId) {
            filter.storeId = options.storeId;
        }

        return Order.findOneAndUpdate(
            filter,
            {
                $set: {
                    status: ORDER_STATUS.CANCELLED,

                    cancellationReason: reason,

                    cancelledAt: new Date()
                },

                $inc: {
                    __v: 1
                }
            },
            {
                new: true,

                runValidators: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async updatePaymentStatus(
        orderId,
        expectedStatus,
        newStatus,
        options = {}
    ) {
        const allowedTransitions = {
            UNPAID: ['PAID', 'FAILED'],

            FAILED: ['UNPAID', 'PAID'],

            PAID: [
                'PARTIALLY_REFUNDED',
                'REFUNDED'
            ],

            PARTIALLY_REFUNDED: ['REFUNDED'],

            REFUNDED: []
        };

        if (
            !allowedTransitions[
                expectedStatus
            ]?.includes(newStatus)
        ) {
            throw new Error(
                'Invalid payment status transition'
            );
        }

        return Order.findOneAndUpdate(
            {
                _id: orderId,

                paymentStatus: expectedStatus
            },
            {
                $set: {
                    paymentStatus: newStatus
                },

                $inc: {
                    __v: 1
                }
            },
            {
                new: true,

                runValidators: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async findExpiredPendingOrders(
        cutoffDate,
        options = {}
    ) {
        return this.findMany(
            {
                status: ORDER_STATUS.PENDING,

                paymentStatus: {
                    $in: [
                        ORDER_PAYMENT_STATUS.UNPAID,

                        ORDER_PAYMENT_STATUS.FAILED
                    ]
                },

                paymentMethod: {
                    $ne: 'COD'
                },

                createdAt: {
                    $lte: cutoffDate
                }
            },
            {
                ...options,

                limit: options.limit ?? 100,

                select:
                    '_id orderCode userId ' +
                    'storeId status paymentStatus',

                sort: {
                    createdAt: 1,

                    _id: 1
                }
            }
        );
    }

    async hasPurchasedProduct(
        userId,
        productId,
        orderId,
        options = {}
    ) {
        return this.exists(
            {
                _id: orderId,

                userId,

                status: ORDER_STATUS.COMPLETED,

                'items.productId': productId
            },
            options
        );
    }

    async countByStatus(
        filter = {},
        options = {}
    ) {
        const query = Order.aggregate([
            {
                $match: filter
            },
            {
                $group: {
                    _id: '$status',

                    count: {
                        $sum: 1
                    }
                }
            }
        ]);

        if (options.session) {
            query.session(options.session);
        }

        return query.exec();
    }

    async countCustomerOrders(
        userId,
        options = {}
    ) {
        return this.count(
            {
                userId
            },
            options
        );
    }
}

module.exports = new OrderRepository();