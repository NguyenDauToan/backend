
'use strict';

const paymentService = require(
    '../services/payment'
);

const response = require('../utils/response');

const {
    ROLES,
    ERROR_CODES,
    SUCCESS_MESSAGES
} = require('../constants');

const {
    ForbiddenError
} = require('../errors');

// ==========================
// MANAGER PERMISSION
// ==========================

function assertManager(actor) {
    if (!actor || actor.role !== ROLES.MANAGER) {
        throw new ForbiddenError(
            'Bạn không có quyền xử lý thanh toán',
            ERROR_CODES.PERMISSION_DENIED
        );
    }
}

// ==========================
// GET PAYMENT BY ORDER
// ==========================

async function getPaymentByOrder(request, reply) {
    const result =
        await paymentService.getPaymentByOrder(
            request.params.orderId,
            request.user
        );

    return response.success(
        reply,
        result
    );
}

// ==========================
// CONFIRM PAYMENT
// ==========================

async function confirmPayment(request, reply) {
    assertManager(request.user);

    const result =
        await paymentService.confirmPayment(
            request.params.orderId,
            request.body,
            request.user
        );

    return response.success(
        reply,
        result,
        SUCCESS_MESSAGES.PAYMENT_SUCCESS
    );
}

// ==========================
// RECORD REFUND
// ==========================

async function recordRefund(request, reply) {
    assertManager(request.user);

    const result =
        await paymentService.recordRefund(
            request.params.orderId,
            request.body,
            request.user
        );

    return response.created(
        reply,
        result,
        'Ghi nhận hoàn tiền thành công'
    );
}

module.exports = {
    getPaymentByOrder,
    confirmPayment,
    recordRefund
};
