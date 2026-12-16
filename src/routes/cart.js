
'use strict';

const controller = require('../controllers/cart');

const validator = require('../validators/cart');

const {
    authenticate,
    customerOnly,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function cartRoutes(app) {

    // Lay gio hang
    app.get('/cart', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.CART_READ)
        ]
    }, controller.getCart);

    // Them san pham vao gio hang
    app.post('/cart/items', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.CART_UPDATE),
            validate({
                body: validator.addCartItemSchema
            })
        ]
    }, controller.addItem);

    // Cap nhat san pham
    app.patch('/cart/items/:variantId', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.CART_UPDATE),
            validate({
                params: validator.cartItemParamsSchema,
                body: validator.updateCartItemSchema
            })
        ]
    }, controller.updateItem);

    // Xoa san pham
    app.delete('/cart/items/:variantId', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.CART_UPDATE),
            validate({
                params: validator.cartItemParamsSchema
            })
        ]
    }, controller.removeItem);

    // Chon hoac bo chon tat ca san pham
    app.patch('/cart/select-all', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.CART_UPDATE),
            validate({
                body: validator.selectAllSchema
            })
        ]
    }, controller.selectAll);

    // Ap dung voucher
    app.post('/cart/voucher', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.CART_UPDATE),
            requirePermission(PERMISSIONS.VOUCHER_USE),
            validate({
                body: validator.applyVoucherSchema
            })
        ]
    }, controller.applyVoucher);

    // Go bo voucher
    app.delete('/cart/voucher', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.CART_UPDATE)
        ]
    }, controller.removeVoucher);

    // Xoa toan bo gio hang
    app.delete('/cart', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.CART_UPDATE)
        ]
    }, controller.clearCart);
}

module.exports = cartRoutes;
