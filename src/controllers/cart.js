
'use strict';

const cartService = require('../services/cart');

const response = require('../utils/response');

const {
    SUCCESS_MESSAGES
} = require('../constants');

// ==========================
// GET CART
// ==========================

async function getCart(request, reply) {
    const result = await cartService.getCart(
        request.user.id
    );

    return response.success(reply, result);
}

// ==========================
// ADD ITEM
// ==========================

async function addItem(request, reply) {
    const result = await cartService.addItem(
        request.user.id,
        request.body
    );

    return response.success(
        reply,
        result,
        SUCCESS_MESSAGES.CART_ITEM_ADDED
    );
}

// ==========================
// UPDATE ITEM
// ==========================

async function updateItem(request, reply) {
    const result = await cartService.updateItem(
        request.user.id,
        request.params.variantId,
        request.body
    );

    return response.success(
        reply,
        result,
        SUCCESS_MESSAGES.CART_UPDATED
    );
}

// ==========================
// REMOVE ITEM
// ==========================

async function removeItem(request, reply) {
    const result = await cartService.removeItem(
        request.user.id,
        request.params.variantId
    );

    return response.success(
        reply,
        result,
        SUCCESS_MESSAGES.CART_ITEM_REMOVED
    );
}

// ==========================
// SELECT ALL ITEMS
// ==========================

async function selectAll(request, reply) {
    const result = await cartService.selectAll(
        request.user.id,
        request.body.isSelected
    );

    return response.success(
        reply,
        result,
        SUCCESS_MESSAGES.CART_UPDATED
    );
}

// ==========================
// APPLY VOUCHER
// ==========================

async function applyVoucher(request, reply) {
    const result = await cartService.applyVoucher(
        request.user.id,
        request.body.code
    );

    return response.success(
        reply,
        result,
        SUCCESS_MESSAGES.VOUCHER_APPLIED
    );
}

// ==========================
// REMOVE VOUCHER
// ==========================

async function removeVoucher(request, reply) {
    const result = await cartService.removeVoucher(
        request.user.id
    );

    return response.success(
        reply,
        result,
        'Đã xóa mã giảm giá khỏi giỏ hàng'
    );
}

// ==========================
// CLEAR CART
// ==========================

async function clearCart(request, reply) {
    const result = await cartService.clearCart(
        request.user.id
    );

    return response.success(
        reply,
        result,
        'Đã làm trống giỏ hàng'
    );
}

module.exports = {
    getCart,
    addItem,
    updateItem,
    removeItem,
    selectAll,
    applyVoucher,
    removeVoucher,
    clearCart
};
