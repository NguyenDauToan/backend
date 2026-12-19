
'use strict';

const mongoose = require('mongoose');

const {
    Payment,
    Order,
    AuditLog
} = require('../models');

const {
    ROLES,
    ERROR_CODES,
    ORDER_STATUS,
    PAYMENT_STATUS,
    ORDER_PAYMENT_STATUS,
    PAYMENT_METHODS
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ForbiddenError,
    ConflictError
} = require('../errors');

const {
    generatePaymentCode
} = require('../utils/orderCode');

const deliveryRepository = require('../repositories/delivery');

const {
    publishPaymentUpdated,
    publishOrderUpdated,
    safePublish
} = require('../sockets/publisher');

const {
    SOCKET_EVENTS
} = require('../constants');

const {
    createLogger
} = require('../utils/logger');

const logger = createLogger('payment-service');

async function publishPaymentRealtime(
    orderId,
    event
) {

    await safePublish(logger, async () => {

        const order = await Order.findById(orderId)
            .select(
                '_id userId orderCode status ' +
                'paymentStatus totalAmount updatedAt'
            )
            .lean()
            .exec();

        if (!order) {
            return;
        }

        publishPaymentUpdated(
            order,
            event
        );

        publishOrderUpdated(order);
    });
}

class PaymentService {

    // ==========================
    // HELPERS
    // ==========================

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền quản lý thanh toán'
            );
        }
    }

    assertTransaction(session) {
        if (!session || !session.inTransaction()) {
            throw new Error(
                'Active transaction is required'
            );
        }
    }

    validatePaymentMethod(method) {
        const supported = [
            PAYMENT_METHODS.COD,
            PAYMENT_METHODS.BANK_TRANSFER
        ];

        if (!supported.includes(method)) {
            throw new BadRequestError(
                'Phương thức thanh toán chưa được hỗ trợ',
                ERROR_CODES.INVALID_PAYMENT_METHOD
            );
        }

        return method;
    }

    serialize(payment) {
        return {
            id: String(payment._id),

            orderId: String(payment.orderId),

            paymentCode: payment.paymentCode,

            transactionId: payment.transactionId,

            provider: payment.provider,

            type: payment.type,

            amount: payment.amount,

            currency: payment.currency,

            status: payment.status,

            processedAt: payment.processedAt,

            createdAt: payment.createdAt
        };
    }

    // ==========================
    // CREATE PAYMENT
    // ==========================

    async createPayment(order, options = {}) {
        const session = options.session;

        this.assertTransaction(session);

        this.validatePaymentMethod(
            order.paymentMethod
        );

        if (
            !Number.isSafeInteger(order.totalAmount) ||
            order.totalAmount < 0
        ) {
            throw new BadRequestError(
                'Số tiền thanh toán không hợp lệ',
                ERROR_CODES.INVALID_PAYMENT_AMOUNT
            );
        }

        const existing = await Payment.findOne({
            orderId: order._id,
            type: 'PAYMENT'
        })
            .session(session)
            .lean()
            .exec();

        if (existing) {
            return this.serialize(existing);
        }

        const payment = new Payment({
            orderId: order._id,

            userId: order.userId,

            paymentCode: generatePaymentCode(),

            provider: order.paymentMethod,

            type: 'PAYMENT',

            amount: order.totalAmount,

            currency: 'VND',

            status: order.totalAmount === 0
                ? PAYMENT_STATUS.SUCCESS
                : PAYMENT_STATUS.PENDING,

            processedAt: order.totalAmount === 0
                ? new Date()
                : null
        });

        await payment.save({ session });

        return this.serialize(payment);
    }

    // ==========================
    // GET PAYMENT
    // ==========================

    async getPaymentByOrder(orderId, actor) {
        if (!actor) {
            throw new ForbiddenError();
        }

        const filter = {
            _id: orderId
        };

        if (actor.role === ROLES.CUSTOMER) {
            filter.userId = actor.id;

        } else if (
            ![
                ROLES.MANAGER,
                ROLES.SUPPORT
            ].includes(actor.role)
        ) {
            throw new ForbiddenError();
        }

        const order = await Order.findOne(filter)
            .select('_id')
            .lean()
            .exec();

        if (!order) {
            throw new NotFoundError(
                'Không tìm thấy đơn hàng',
                ERROR_CODES.ORDER_NOT_FOUND
            );
        }

        const payments = await Payment.find({
            orderId
        })
            .sort({
                createdAt: -1,
                _id: -1
            })
            .limit(100)
            .lean()
            .exec();

        return payments.map(
            payment => this.serialize(payment)
        );
    }

    // ==========================
    // CONFIRM MANUAL PAYMENT
    // ==========================

    async confirmPayment(
        orderId,
        data,
        actor
    ) {
        this.assertManager(actor);

        const result = await mongoose.connection.transaction(
            async session => {
                const order = await Order.findById(
                    orderId
                )
                    .session(session)
                    .exec();

                if (!order) {
                    throw new NotFoundError(
                        'Không tìm thấy đơn hàng',
                        ERROR_CODES.ORDER_NOT_FOUND
                    );
                }

                if ([
                    ORDER_STATUS.CANCELLED,
                    ORDER_STATUS.RETURNED
                ].includes(order.status)) {
                    throw new ConflictError(
                        'Không thể xác nhận thanh toán'
                    );
                }

                this.validatePaymentMethod(
                    order.paymentMethod
                );

                const payment = await Payment.findOne({
                    orderId,
                    type: 'PAYMENT'
                })
                    .session(session)
                    .exec();

                if (!payment) {
                    throw new NotFoundError(
                        'Không tìm thấy giao dịch',
                        ERROR_CODES.PAYMENT_NOT_FOUND
                    );
                }


                if (payment.status === PAYMENT_STATUS.SUCCESS) {

                    if (data.amount !== payment.amount) {
                        throw new ConflictError(
                            'Số tiền không khớp với giao dịch đã xác nhận'
                        );
                    }

                    if (
                        order.paymentMethod === PAYMENT_METHODS.BANK_TRANSFER &&
                        (
                            typeof data.transactionId !== 'string' ||
                            data.transactionId.trim() !== payment.transactionId
                        )
                    ) {
                        throw new ConflictError(
                            'Mã giao dịch không khớp với giao dịch đã xác nhận'
                        );
                    }

                    return {
                        payment: this.serialize(payment),
                        isNew: false
                    };
                }


                if (
                    payment.status !== PAYMENT_STATUS.PENDING ||
                    order.paymentStatus !==
                    ORDER_PAYMENT_STATUS.UNPAID
                ) {
                    throw new ConflictError(
                        'Giao dịch không thể xác nhận'
                    );
                }

                if (
                    data.amount !== payment.amount ||
                    payment.amount !== order.totalAmount
                ) {
                    throw new BadRequestError(
                        'Số tiền thanh toán không chính xác',
                        ERROR_CODES.INVALID_PAYMENT_AMOUNT
                    );
                }

                if (
                    order.paymentMethod ===
                    PAYMENT_METHODS.COD &&
                    order.status !== ORDER_STATUS.DELIVERED
                ) {
                    throw new ConflictError(
                        'Đơn COD chưa được giao thành công'
                    );
                }

                if (
                    order.paymentMethod ===
                    PAYMENT_METHODS.BANK_TRANSFER
                ) {
                    if (
                        typeof data.transactionId !== 'string' ||
                        !data.transactionId.trim() ||
                        data.transactionId.length > 200
                    ) {
                        throw new BadRequestError(
                            'Mã giao dịch ngân hàng là bắt buộc'
                        );
                    }

                    payment.transactionId =
                        data.transactionId.trim();
                }
                // ==========================================
                // INTERNAL SHIPPER COD RECONCILIATION
                // ==========================================

                if (

                    order.paymentMethod ===

                    PAYMENT_METHODS.COD
                ) {

                    const delivery =
                        await deliveryRepository.findByOrderId(

                            orderId,

                            { session }
                        );

                    if (

                        !delivery ||

                        !delivery.shipperId ||

                        String(delivery.storeId) !==

                        String(order.storeId)
                    ) {

                        throw new ConflictError(
                            'Không tìm thấy giao dịch COD của Shipper'
                        );
                    }

                    const reconciled =
                        await deliveryRepository.reconcileCod(

                            delivery._id,

                            actor.id,

                            payment.amount,

                            { session }
                        );

                    if (!reconciled) {

                        throw new ConflictError(
                            'Tiền COD chưa được báo cáo hoặc số tiền đối soát không hợp lệ'
                        );
                    }
                }
                payment.status = PAYMENT_STATUS.SUCCESS;

                payment.processedAt = new Date();

                order.paymentStatus =
                    ORDER_PAYMENT_STATUS.PAID;

                await payment.save({ session });

                await order.save({ session });

                await AuditLog.create([
                    {
                        userId: actor.id,

                        role: actor.role,

                        action: 'PAYMENT_CONFIRM',

                        resource: 'Payment',

                        resourceId: payment._id,

                        description:
                            'Xác nhận thanh toán thủ công',

                        newData: {
                            amount: payment.amount,
                            provider: payment.provider
                        },

                        status: 'SUCCESS'
                    }
                ], { session });

                return {
                    payment: this.serialize(payment),
                    isNew: true
                };
            }
        );
        if (result.isNew) {

            await publishPaymentRealtime(
                orderId,
                SOCKET_EVENTS.PAYMENT_SUCCESS
            );
        }

        return result.payment;
    }

    // ==========================
    // CANCEL PENDING PAYMENT
    // INTERNAL USE
    // ==========================

    async cancelPendingPayment(
        orderId,
        options = {}
    ) {
        const session = options.session;

        this.assertTransaction(session);

        await Payment.updateMany(
            {
                orderId,

                type: 'PAYMENT',

                status: PAYMENT_STATUS.PENDING
            },
            {
                $set: {
                    status: PAYMENT_STATUS.CANCELLED,

                    processedAt: new Date()
                }
            },
            { session }
        );
    }

    // ==========================
    // RECORD MANUAL REFUND
    // ==========================

    async recordRefund(orderId, data, actor) {
        this.assertManager(actor);

        if (
            !Number.isSafeInteger(data.amount) ||
            data.amount <= 0
        ) {
            throw new BadRequestError(
                'Số tiền hoàn không hợp lệ'
            );
        }

        if (
            typeof data.transactionId !== 'string' ||
            !data.transactionId.trim() ||
            data.transactionId.length > 200
        ) {
            throw new BadRequestError(
                'Mã chứng từ hoàn tiền là bắt buộc'
            );
        }

        const transactionId =
            data.transactionId.trim();

        const result = await mongoose.connection.transaction(
            async session => {
                const order = await Order.findById(
                    orderId
                )
                    .session(session)
                    .exec();

                if (!order) {
                    throw new NotFoundError(
                        'Không tìm thấy đơn hàng'
                    );
                }

                if (![
                    ORDER_STATUS.CANCELLED,
                    ORDER_STATUS.RETURNED
                ].includes(order.status)) {
                    throw new ConflictError(
                        'Đơn hàng chưa đủ điều kiện hoàn tiền'
                    );
                }

                const original = await Payment.findOne({
                    orderId,

                    type: 'PAYMENT',

                    status: PAYMENT_STATUS.SUCCESS
                })
                    .session(session)
                    .exec();

                if (!original) {
                    throw new ConflictError(
                        'Đơn hàng chưa thanh toán'
                    );
                }

                this.validatePaymentMethod(
                    original.provider
                );

                const existing = await Payment.findOne({
                    provider: original.provider,
                    transactionId
                })
                    .session(session)
                    .lean()
                    .exec();

                if (existing) {
                    if (
                        existing.type !== 'REFUND' ||
                        String(existing.orderId) !==
                        String(orderId) ||
                        existing.amount !== data.amount
                    ) {
                        throw new ConflictError(
                            'Mã giao dịch đã được sử dụng'
                        );
                    }

                    return {
                        payment: this.serialize(existing),
                        isNew: false
                    };
                }

                // Serialize concurrent refund requests.
                await Payment.updateOne(
                    { _id: original._id },
                    { $inc: { __v: 1 } },
                    { session }
                );

                const refunds = await Payment.aggregate([
                    {
                        $match: {
                            parentPaymentId: original._id,

                            type: 'REFUND',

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

                            total: { $sum: '$amount' }
                        }
                    }
                ]).session(session);

                const refundedAmount =
                    refunds[0]?.total || 0;

                const totalRefund =
                    refundedAmount + data.amount;

                if (totalRefund > original.amount) {
                    throw new BadRequestError(
                        'Số tiền hoàn vượt quá số tiền đã thanh toán'
                    );
                }

                const refund = new Payment({
                    orderId: order._id,

                    userId: order.userId,

                    paymentCode: generatePaymentCode(),

                    transactionId,

                    provider: original.provider,

                    type: 'REFUND',

                    parentPaymentId: original._id,

                    amount: data.amount,

                    currency: 'VND',

                    status: PAYMENT_STATUS.SUCCESS,

                    processedAt: new Date()
                });

                await refund.save({ session });

                order.paymentStatus =
                    totalRefund === original.amount
                        ? ORDER_PAYMENT_STATUS.REFUNDED
                        : ORDER_PAYMENT_STATUS.PARTIALLY_REFUNDED;

                await order.save({ session });

                await AuditLog.create([
                    {
                        userId: actor.id,

                        role: actor.role,

                        action: 'PAYMENT_REFUND',

                        resource: 'Payment',

                        resourceId: refund._id,

                        description:
                            'Ghi nhận hoàn tiền thủ công',

                        newData: {
                            amount: refund.amount
                        },

                        status: 'SUCCESS'
                    }
                ], { session });

                return {
                    payment: this.serialize(refund),
                    isNew: true
                };
            }
        );
        if (result.isNew) {
            await publishPaymentRealtime(
                orderId,
                SOCKET_EVENTS.PAYMENT_REFUNDED
            );
        }
        return result.payment;
    }
}

module.exports = new PaymentService();
