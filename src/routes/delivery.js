
'use strict';

const controller = require('../controllers/delivery');

const validator = require('../validators/delivery');

const {
    authenticate,
    customerOnly,
    managerOnly,
    requirePermission,
    requireAnyPermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function deliveryRoutes(app) {

    // Tinh phi van chuyen
    app.post('/delivery/estimate', {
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
                body: validator.estimateShippingSchema
            })
        ]
    }, controller.estimateShipping);

    // Theo doi giao hang
    app.get('/orders/:orderId/delivery', {
        preHandler: [
            authenticate,
            requireAnyPermission(
                PERMISSIONS.DELIVERY_TRACK_OWN,
                PERMISSIONS.DELIVERY_READ_ALL
            ),
            validate({
                params: validator.orderIdParamsSchema
            })
        ]
    }, controller.getDeliveryByOrder);

    // Cap nhat vi tri giao hang
    app.patch('/admin/orders/:orderId/delivery/location', {
        config: {
            rateLimit: {
                max: 120,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.DELIVERY_UPDATE),
            validate({
                params: validator.orderIdParamsSchema,
                body: validator.updateLocationSchema
            })
        ]
    }, controller.updateLocation);
}

module.exports = deliveryRoutes;
