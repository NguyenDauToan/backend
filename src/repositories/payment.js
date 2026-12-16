'use strict';

const BaseRepository = require('./base');

const {
    Payment
} = require('../models');

const {
    PAYMENT_STATUS,

    PAYMENT_TYPES
} = require('../constants');

class PaymentRepository extends BaseRepository {
    constructor() {
        super(Payment);
    }

    async createPayment(
        data,
        options = {}
    ) {
        return this.create(
            data,
            options
        );
    }

    async findByPaymentCode(
        paymentCode,
        options = {}
    ) {
        return this.findOne(
            {
                paymentCode
            },
            options
        );
    }

    async findByTransactionId(
        provider,
        transactionId,
        options = {}
    ) {
        return this.findOne(
            {
                provider,

                transactionId
            },
            options
        );
    }

    async findCustomerPayment(
        paymentId,
        userId,
        options = {}
    ) {
        return this.findOne(
            {
                _id: paymentId,

                userId
            },
            options
        );
    }

    async findByOrderId(
        orderId,
        options = {}
    ) {
        return this.findMany(
            {
                orderId
            },
            {
                ...options,

                limit: options.limit ?? 100,

                sort: {
                    createdAt: -1,

                    _id: -1
                }
            }
        );
    }

    async findPendingPayment(
        orderId,
        provider,
        options = {}
    ) {
        return this.findOne(
            {
                orderId,

                provider,

                type: PAYMENT_TYPES.PAYMENT,

                status: PAYMENT_STATUS.PENDING
            },
            {
                ...options,

                sort: {
                    createdAt: -1,

                    _id: -1
                }
            }
        );
    }

    async findSuccessfulPayment(
        orderId,
        options = {}
    ) {
        return this.findOne(
            {
                orderId,

                type: PAYMENT_TYPES.PAYMENT,

                status: PAYMENT_STATUS.SUCCESS
            },
            options
        );
    }

    async markSuccess(
        paymentId,
        transactionId,
        options = {}
    ) {
        const update = {
            status: PAYMENT_STATUS.SUCCESS,

            processedAt: new Date()
        };

        if (
            typeof transactionId === 'string' &&
            transactionId.trim()
        ) {
            update.transactionId =
                transactionId.trim();
        }

        return Payment.findOneAndUpdate(
            {
                _id: paymentId,

                status: PAYMENT_STATUS.PENDING
            },
            {
                $set: update,

                $unset: {
                    failureReason: 1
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

    async markFailed(
        paymentId,
        reason,
        options = {}
    ) {
        return Payment.findOneAndUpdate(
            {
                _id: paymentId,

                status: PAYMENT_STATUS.PENDING
            },
            {
                $set: {
                    status: PAYMENT_STATUS.FAILED,

                    failureReason: reason,

                    processedAt: new Date()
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

    async cancelPayment(
        paymentId,
        options = {}
    ) {
        return Payment.findOneAndUpdate(
            {
                _id: paymentId,

                status: PAYMENT_STATUS.PENDING
            },
            {
                $set: {
                    status:
                        PAYMENT_STATUS.CANCELLED,

                    processedAt: new Date()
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

    async createRefund(
        originalPayment,
        data,
        options = {}
    ) {
        if (
            originalPayment.type !==
                PAYMENT_TYPES.PAYMENT ||

            originalPayment.status !==
                PAYMENT_STATUS.SUCCESS
        ) {
            throw new Error(
                'Invalid original payment'
            );
        }

        if (
            !Number.isSafeInteger(data.amount) ||
            data.amount <= 0 ||
            data.amount > originalPayment.amount
        ) {
            throw new RangeError(
                'Invalid refund amount'
            );
        }

        const refund = new Payment({
            orderId: originalPayment.orderId,

            userId: originalPayment.userId,

            paymentCode: data.paymentCode,

            provider: originalPayment.provider,

            type: PAYMENT_TYPES.REFUND,

            parentPaymentId:
                originalPayment._id,

            amount: data.amount,

            currency:
                originalPayment.currency || 'VND',

            status: PAYMENT_STATUS.PENDING
        });

        return refund.save({
            session: options.session
        });
    }

    async sumRefundAmount(
        paymentId,
        options = {}
    ) {
        const query = Payment.aggregate([
            {
                $match: {
                    parentPaymentId:
                        Payment.schema.path(
                            'parentPaymentId'
                        ).cast(paymentId),

                    type: PAYMENT_TYPES.REFUND,

                    status: {
                        $in: [
                            PAYMENT_STATUS.PENDING,

                            PAYMENT_STATUS.SUCCESS
                        ]
                    }
                }
            },
            {
                $group: {
                    _id: null,

                    total: {
                        $sum: '$amount'
                    }
                }
            }
        ]);

        if (options.session) {
            query.session(options.session);
        }

        const result = await query.exec();

        return result[0]?.total ?? 0;
    }

    async findPayments(
        query = {},
        options = {}
    ) {
        const filter = {};

        const allowedFields = [
            'orderId',

            'userId',

            'provider',

            'status',

            'type'
        ];

        for (const field of allowedFields) {
            if (query[field] !== undefined) {
                filter[field] = query[field];
            }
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

    async findPendingPaymentsBefore(
        cutoffDate,
        options = {}
    ) {
        return this.findMany(
            {
                status: PAYMENT_STATUS.PENDING,

                type: PAYMENT_TYPES.PAYMENT,

                provider: {
                    $nin: [
                        'COD',

                        'BANK_TRANSFER'
                    ]
                },

                createdAt: {
                    $lte: cutoffDate
                }
            },
            {
                ...options,

                limit: options.limit ?? 100,

                sort: {
                    createdAt: 1,

                    _id: 1
                }
            }
        );
    }
}

module.exports = new PaymentRepository();