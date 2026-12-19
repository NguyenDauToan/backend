
'use strict';

const controller = require('../controllers/order');

const validator = require('../validators/order');

const {
    idParamsSchema
} = require('../validators/common');

const {
    authenticate,
    customerOnly,
    staffOnly,
    managerOnly,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function orderRoutes(app) {

    // =====================================
    // CUSTOMER ROUTES
    // =====================================

    // Xem truoc thong tin thanh toan
    app.post('/orders/preview', {
        config: {
            rateLimit: {
                max: 30,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ORDER_CREATE),
            validate({
                body: validator.checkoutPreviewSchema
            })
        ]
    }, controller.previewCheckout);

    // Tao don hang
    app.post('/orders', {
        config: {
            rateLimit: {
                max: 10,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ORDER_CREATE),
            validate({
                body: validator.createOrderSchema
            })
        ]
    }, controller.createOrder);

    // Danh sach don hang cua khach hang
    app.get('/orders', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ORDER_READ_OWN),
            validate({
                query: validator.orderListQuerySchema
            })
        ]
    }, controller.getOrders);

    // Chi tiet don hang
    app.get('/orders/:id', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ORDER_READ_OWN),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.getOrderById);

    // Khach hang huy don hang
    app.patch('/orders/:id/cancel', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ORDER_CANCEL_OWN),
            validate({
                params: idParamsSchema,
                body: validator.cancelOrderSchema
            })
        ]
    }, controller.cancelOrder);


    // =====================================
    // STAFF AND MANAGER ROUTES
    // =====================================

    // Danh sach tat ca don hang
    app.get('/admin/orders', {
        preHandler: [
            authenticate,
            staffOnly,
            requirePermission(PERMISSIONS.ORDER_READ_ALL),
            validate({
                query: validator.orderListQuerySchema
            })
        ]
    }, controller.getOrders);

    // Chi tiet don hang
    app.get('/admin/orders/:id', {
        preHandler: [
            authenticate,
            staffOnly,
            requirePermission(PERMISSIONS.ORDER_READ_ALL),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.getOrderById);

    // Cap nhat trang thai don hang
    app.patch('/admin/orders/:id/status', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(
                PERMISSIONS.ORDER_UPDATE_STATUS
            ),
            validate({
                params: idParamsSchema,
                body: validator.updateOrderStatusSchema
            })
        ]
    }, controller.updateOrderStatus);

    // Quan ly huy don hang
    app.patch('/admin/orders/:id/cancel', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.ORDER_CANCEL),
            validate({
                params: idParamsSchema,
                body: validator.cancelOrderSchema
            })
        ]
    }, controller.cancelOrder);

    // Xac nhan da nhan lai hang thuc te
    app.post('/admin/orders/:id/return/confirm', {

        config: {
            rateLimit: {
                max: 10,
                timeWindow: 60000
            }
        },

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(
                PERMISSIONS.ORDER_UPDATE_STATUS
            ),
            validate({
                params: idParamsSchema,
                body: validator.confirmReturnedGoodsSchema
            })
        ]

    }, controller.confirmReturnedGoods);


}

module.exports = orderRoutes;
