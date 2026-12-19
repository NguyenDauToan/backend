
'use strict';

const controller = require('../controllers/payment');

const validator = require('../validators/payment');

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

async function paymentRoutes(app) {

    // =====================================
    // CUSTOMER ROUTES
    // =====================================

    // Lay thong tin thanh toan ca nhan
    app.get('/orders/:orderId/payment', {

        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(
                PERMISSIONS.PAYMENT_READ_OWN
            ),
            validate({
                params: validator.orderIdParamsSchema
            })
        ]

    }, controller.getPaymentByOrder);


    // =====================================
    // STAFF ROUTES
    // =====================================

    // Lay thong tin thanh toan khach hang
    app.get('/admin/orders/:orderId/payment', {

        preHandler: [
            authenticate,
            staffOnly,
            requirePermission(
                PERMISSIONS.PAYMENT_READ_ALL
            ),
            validate({
                params: validator.orderIdParamsSchema
            })
        ]

    }, controller.getPaymentByOrder);


    // =====================================
    // MANAGER ROUTES
    // =====================================

    // Xac nhan thanh toan
    app.post('/admin/orders/:orderId/payment/confirm', {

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
                PERMISSIONS.PAYMENT_CONFIRM
            ),
            validate({
                params: validator.orderIdParamsSchema,
                body: validator.confirmPaymentSchema
            })
        ]

    }, controller.confirmPayment);


    // Ghi nhan hoan tien
    app.post('/admin/orders/:orderId/payment/refund', {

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
                PERMISSIONS.PAYMENT_REFUND
            ),
            validate({
                params: validator.orderIdParamsSchema,
                body: validator.recordRefundSchema
            })
        ]

    }, controller.recordRefund);

}

module.exports = paymentRoutes;
