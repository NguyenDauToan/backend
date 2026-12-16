
'use strict';

const orderService = require('../services/order');

const response = require('../utils/response');

const {
    ROLES,
    ERROR_CODES,
    SUCCESS_MESSAGES
} = require('../constants');

const {
    BadRequestError,
    ForbiddenError
} = require('../errors');

// ==========================
// ROLE CHECK
// ==========================

function assertCustomer(actor) {
    if (!actor || actor.role !== ROLES.CUSTOMER) {
        throw new ForbiddenError(
            'Chức năng chỉ dành cho khách hàng',
            ERROR_CODES.PERMISSION_DENIED
        );
    }
}

function assertManager(actor) {
    if (!actor || actor.role !== ROLES.MANAGER) {
        throw new ForbiddenError(
            'Bạn không có quyền quản lý đơn hàng',
            ERROR_CODES.PERMISSION_DENIED
        );
    }
}

// ==========================
// IDEMPOTENCY KEY
// ==========================

function getIdempotencyKey(request) {
    const key = request.headers['idempotency-key'];

    if (
        typeof key !== 'string' ||
        !/^[a-zA-Z0-9_-]{16,128}$/.test(key)
    ) {
        throw new BadRequestError(
            'Idempotency-Key không hợp lệ'
        );
    }

    return key;
}

// ==========================
// PREVIEW CHECKOUT
// ==========================

async function previewCheckout(request, reply) {
    assertCustomer(request.user);

    const result = await orderService.previewCheckout(
        request.body,
        request.user
    );

    return response.success(
        reply,
        result,
        'Tính toán đơn hàng thành công'
    );
}

// ==========================
// CREATE ORDER
// ==========================

async function createOrder(request, reply) {
    assertCustomer(request.user);

    const idempotencyKey = getIdempotencyKey(
        request
    );

    const result = await orderService.createOrder(
        request.body,
        request.user,
        idempotencyKey
    );

    return response.created(
        reply,
        result,
        SUCCESS_MESSAGES.ORDER_CREATED
    );
}

// ==========================
// GET ORDER DETAIL
// ==========================

async function getOrderById(request, reply) {
    const result = await orderService.getOrderById(
        request.params.id,
        request.user
    );

    return response.success(
        reply,
        result
    );
}

// ==========================
// GET ORDER LIST
// ==========================

async function getOrders(request, reply) {
    const result = await orderService.getOrders(
        request.query,
        request.user
    );

    return response.paginated(
        reply,
        result.items,
        result.pagination
    );
}

// ==========================
// CANCEL ORDER
// ==========================

async function cancelOrder(request, reply) {
    if (
        !request.user ||
        ![
            ROLES.CUSTOMER,
            ROLES.MANAGER
        ].includes(request.user.role)
    ) {
        throw new ForbiddenError(
            'Bạn không có quyền hủy đơn hàng',
            ERROR_CODES.PERMISSION_DENIED
        );
    }

    const result = await orderService.cancelOrder(
        request.params.id,
        request.body.reason,
        request.user
    );

    return response.success(
        reply,
        result,
        SUCCESS_MESSAGES.ORDER_CANCELLED
    );
}

// ==========================
// UPDATE ORDER STATUS
// ==========================

async function updateOrderStatus(request, reply) {
    assertManager(request.user);

    const result =
        await orderService.updateOrderStatus(
            request.params.id,
            request.body,
            request.user
        );

    return response.success(
        reply,
        result,
        SUCCESS_MESSAGES.ORDER_UPDATED
    );
}

// ==========================
// CONFIRM RETURNED GOODS
// ==========================

async function confirmReturnedGoods(
    request,
    reply
) {
    assertManager(request.user);

    const result =
        await orderService.confirmReturnedGoods(
            request.params.id,
            request.body,
            request.user
        );

    return response.success(
        reply,
        result,
        'Xác nhận hàng hoàn trả thành công'
    );
}

module.exports = {
    previewCheckout,
    createOrder,
    getOrderById,
    getOrders,
    cancelOrder,
    updateOrderStatus,
    confirmReturnedGoods
};
