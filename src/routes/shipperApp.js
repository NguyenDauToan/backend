'use strict';

const controller = require(
    '../controllers/shipperApp'
);

const validator = require(
    '../validators/shipperApp'
);

const {
    authenticate,
    requirePermission,
    validate
} = require('../middleware');

const {
    ROLES,
    PERMISSIONS
} = require('../constants');

const {
    ForbiddenError
} = require('../errors');

// ==========================================
// SHIPPER ROLE GUARD
// ==========================================

async function shipperOnly(request) {

    if (
        request.user?.role !== ROLES.SHIPPER
    ) {

        throw new ForbiddenError(
            'Chỉ Shipper được phép truy cập'
        );
    }
}

// ==========================================
// ROUTE OPTIONS BUILDER
// ==========================================

function protectedRoute(
    permission,
    schemas = null,
    extraPermissions = []
) {

    const preHandler = [

        authenticate,

        shipperOnly,

        requirePermission(permission),

        ...extraPermissions.map(
            permission => requirePermission(
                permission
            )
        )
    ];

    if (schemas) {

        preHandler.push(
            validate(schemas)
        );
    }

    return {
        preHandler
    };
}

// ==========================================
// SHIPPER APPLICATION ROUTES
// ==========================================

async function shipperAppRoutes(app) {

    // ======================================
    // PROFILE
    // ======================================

    app.get(

        '/shipper/me',

        protectedRoute(
            PERMISSIONS.SHIPPER_PROFILE_READ
        ),

        controller.getProfile
    );

    // ======================================
    // UPDATE PRESENCE
    // ======================================

    app.patch(

        '/shipper/me/presence',

        protectedRoute(

            PERMISSIONS.SHIPPER_AVAILABILITY_UPDATE,

            {
                body:
                    validator.updatePresenceSchema
            }
        ),

        controller.updatePresence
    );

    // ======================================
    // HEARTBEAT
    // ======================================

    app.post(

        '/shipper/me/heartbeat',

        {

            ...protectedRoute(

                PERMISSIONS.SHIPPER_AVAILABILITY_UPDATE,

                {
                    body:
                        validator.emptyBodySchema
                }
            ),

            config: {

                rateLimit: {

                    max: 12,

                    timeWindow: 60000
                }
            }
        },

        controller.heartbeat
    );

    // ======================================
    // AVAILABLE DELIVERIES
    // ======================================

    app.get(

        '/shipper/deliveries/available',

        protectedRoute(

            PERMISSIONS.SHIPPER_DELIVERY_AVAILABLE,

            {
                query:
                    validator.paginationQuerySchema
            }
        ),

        controller.getAvailableDeliveries
    );

    // ======================================
    // ACTIVE DELIVERIES
    // ======================================

    app.get(

        '/shipper/deliveries/active',

        protectedRoute(

            PERMISSIONS.SHIPPER_DELIVERY_READ_OWN
        ),

        controller.getActiveDeliveries
    );

    // ======================================
    // DELIVERY HISTORY
    // ======================================

    app.get(

        '/shipper/deliveries/history',

        protectedRoute(

            PERMISSIONS.SHIPPER_HISTORY_READ,

            {
                query:
                    validator.deliveryHistoryQuerySchema
            }
        ),

        controller.getHistory
    );

    // ======================================
    // DELIVERY DETAIL
    // ======================================

    app.get(

        '/shipper/deliveries/:deliveryId',

        protectedRoute(

            PERMISSIONS.SHIPPER_DELIVERY_READ_OWN,

            {
                params:
                    validator.deliveryIdParamsSchema
            }
        ),

        controller.getDelivery
    );

    // ======================================
    // ACCEPT DELIVERY
    // ======================================

    app.post(

        '/shipper/deliveries/:deliveryId/accept',

        protectedRoute(

            PERMISSIONS.SHIPPER_DELIVERY_ACCEPT,

            {
                params:
                    validator.deliveryIdParamsSchema,

                body:
                    validator.emptyBodySchema
            }
        ),

        controller.acceptDelivery
    );

    // ======================================
    // RELEASE DELIVERY
    // ======================================

    app.post(

        '/shipper/deliveries/:deliveryId/release',

        protectedRoute(

            PERMISSIONS.SHIPPER_DELIVERY_RELEASE,

            {
                params:
                    validator.deliveryIdParamsSchema,

                body:
                    validator.emptyBodySchema
            }
        ),

        controller.releaseDelivery
    );

    // ======================================
    // PICKUP DELIVERY
    // ======================================

    app.post(

        '/shipper/deliveries/:deliveryId/pickup',

        protectedRoute(

            PERMISSIONS.SHIPPER_DELIVERY_PICKUP,

            {
                params:
                    validator.deliveryIdParamsSchema,

                body:
                    validator.emptyBodySchema
            }
        ),

        controller.pickupDelivery
    );

    // ======================================
    // START DELIVERY
    // ======================================

    app.post(

        '/shipper/deliveries/:deliveryId/start',

        protectedRoute(

            PERMISSIONS.SHIPPER_DELIVERY_START,

            {
                params:
                    validator.deliveryIdParamsSchema,

                body:
                    validator.emptyBodySchema
            }
        ),

        controller.startDelivery
    );

    // ======================================
    // COMPLETE DELIVERY
    // ======================================

    app.post(

        '/shipper/deliveries/:deliveryId/complete',

        protectedRoute(

            PERMISSIONS.SHIPPER_DELIVERY_COMPLETE,

            {
                params:
                    validator.deliveryIdParamsSchema,

                body:
                    validator.completeDeliverySchema
            },

            [
                PERMISSIONS.SHIPPER_COD_REPORT
            ]
        ),

        controller.completeDelivery
    );

    // ======================================
    // FAILED DELIVERY
    // ======================================

    app.post(

        '/shipper/deliveries/:deliveryId/fail',

        protectedRoute(

            PERMISSIONS.SHIPPER_DELIVERY_FAIL,

            {
                params:
                    validator.deliveryIdParamsSchema,

                body:
                    validator.failDeliverySchema
            }
        ),

        controller.failDelivery
    );

    // ======================================
    // STATISTICS
    // ======================================

    app.get(

        '/shipper/statistics',

        protectedRoute(

            PERMISSIONS.SHIPPER_STATISTICS_READ_OWN,

            {
                query:
                    validator.statisticsQuerySchema
            }
        ),

        controller.getStatistics
    );

    // ======================================
    // PENDING COD
    // ======================================

    app.get(

        '/shipper/cod/pending',

        protectedRoute(

            PERMISSIONS.SHIPPER_COD_READ_OWN,

            {
                query:
                    validator.paginationQuerySchema
            }
        ),

        controller.getPendingCod
    );
}

module.exports = shipperAppRoutes;