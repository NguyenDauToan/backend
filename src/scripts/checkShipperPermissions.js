
'use strict';

const assert = require('node:assert/strict');

const constants = require('../constants');

const middleware = require('../middleware');

const {
    ROLES,
    STAFF_ROLES,
    WEB_ROLES,
    MOBILE_ROLES,
    GOOGLE_AUTH_ROLES,
    PERMISSIONS,
    ROLE_PERMISSIONS,
    DELIVERY_STATUS,
    canTransitionDelivery,
    ACTIVE_DELIVERY_STATUSES,
    SHIPPER_POLICY,
    SHIPPER_GPS_POLICY,
    SOCKET_NAMESPACES,
    SOCKET_EVENTS,
    SOCKET_ROOMS,
    ERROR_CODES
} = constants;

async function main() {

    console.log(
        '\n===== SHIPPER PERMISSION CHECK =====\n'
    );

    // ======================================
    // ROLES
    // ======================================

    assert.equal(
        ROLES.SHIPPER,
        'SHIPPER'
    );

    assert.equal(
        Object.keys(ROLES).length,
        4
    );

    console.log('[OK] Four user roles');

    // ======================================
    // PLATFORM GROUPS
    // ======================================

    assert.ok(
        STAFF_ROLES.includes(ROLES.SHIPPER)
    );

    assert.ok(
        MOBILE_ROLES.includes(ROLES.SHIPPER)
    );

    assert.ok(
        MOBILE_ROLES.includes(ROLES.CUSTOMER)
    );

    assert.ok(
        WEB_ROLES.includes(ROLES.MANAGER)
    );

    assert.ok(
        WEB_ROLES.includes(ROLES.SUPPORT)
    );

    assert.ok(
        !WEB_ROLES.includes(ROLES.SHIPPER)
    );

    assert.deepEqual(
        GOOGLE_AUTH_ROLES,
        [ROLES.CUSTOMER]
    );

    console.log('[OK] Platform role groups');

    // ======================================
    // PERMISSIONS
    // ======================================

    const shipperPermissions =
        ROLE_PERMISSIONS[ROLES.SHIPPER];

    assert.ok(
        Array.isArray(shipperPermissions)
    );

    const requiredPermissions = [

        'SHIPPER_DELIVERY_AVAILABLE',

        'SHIPPER_DELIVERY_ACCEPT',

        'SHIPPER_DELIVERY_RELEASE',

        'SHIPPER_DELIVERY_PICKUP',

        'SHIPPER_DELIVERY_START',

        'SHIPPER_DELIVERY_LOCATION',

        'SHIPPER_DELIVERY_COMPLETE',

        'SHIPPER_DELIVERY_FAIL',

        'SHIPPER_COD_REPORT'
    ];

    for (const name of requiredPermissions) {

        assert.equal(
            typeof PERMISSIONS[name],
            'string',
            `Missing permission: ${name}`
        );

        assert.ok(
            shipperPermissions.includes(
                PERMISSIONS[name]
            ),
            `Shipper permission missing: ${name}`
        );
    }

    console.log('[OK] Shipper permissions');

    // ======================================
    // FORBIDDEN PERMISSIONS
    // ======================================

    const forbiddenPermissions = [

        'ORDER_READ_ALL',

        'ORDER_UPDATE_STATUS',

        'PAYMENT_CONFIRM',

        'PAYMENT_REFUND',

        'USER_CREATE',

        'USER_BLOCK',

        'PRODUCT_CREATE',

        'INVENTORY_ADJUST',

        'DELIVERY_COD_RECONCILE'
    ];

    for (const name of forbiddenPermissions) {

        if (PERMISSIONS[name]) {

            assert.ok(
                !shipperPermissions.includes(
                    PERMISSIONS[name]
                ),
                `Forbidden permission: ${name}`
            );
        }
    }

    assert.ok(
        !shipperPermissions.includes(undefined),
        'Undefined permission detected'
    );

    console.log('[OK] Shipper permission isolation');

    // ======================================
    // MANAGER PERMISSIONS
    // ======================================

    const managerPermissions =
        ROLE_PERMISSIONS[ROLES.MANAGER];

    assert.ok(
        managerPermissions.includes(
            PERMISSIONS.SHIPPER_CREATE
        )
    );

    assert.ok(
        managerPermissions.includes(
            PERMISSIONS.DELIVERY_COD_RECONCILE
        )
    );

    assert.ok(
        !managerPermissions.includes(
            PERMISSIONS.SHIPPER_DELIVERY_ACCEPT
        )
    );

    console.log('[OK] Manager permissions');

    // ======================================
    // CUSTOMER ISOLATION
    // ======================================

    assert.ok(
        !ROLE_PERMISSIONS[ROLES.CUSTOMER]
            .includes(
                PERMISSIONS.SHIPPER_DELIVERY_ACCEPT
            )
    );

    assert.ok(
        !ROLE_PERMISSIONS[ROLES.SUPPORT]
            .includes(
                PERMISSIONS.SHIPPER_DELIVERY_ACCEPT
            )
    );

    console.log('[OK] Customer and Support isolation');

    // ======================================
    // DELIVERY TRANSITIONS
    // ======================================

    assert.equal(
        DELIVERY_STATUS.AVAILABLE,
        'AVAILABLE'
    );

    const allowedTransitions = [

        ['PENDING', 'AVAILABLE'],

        ['AVAILABLE', 'ASSIGNED'],

        ['ASSIGNED', 'AVAILABLE'],

        ['ASSIGNED', 'PICKED_UP'],

        ['PICKED_UP', 'IN_TRANSIT'],

        ['IN_TRANSIT', 'DELIVERED'],

        ['IN_TRANSIT', 'FAILED']
    ];

    for (const [from, to] of allowedTransitions) {

        assert.equal(
            canTransitionDelivery(from, to),
            true,
            `Expected transition: ${from} -> ${to}`
        );
    }

    const invalidTransitions = [

        ['PENDING', 'DELIVERED'],

        ['AVAILABLE', 'DELIVERED'],

        ['PICKED_UP', 'AVAILABLE'],

        ['IN_TRANSIT', 'AVAILABLE'],

        ['DELIVERED', 'ASSIGNED'],

        ['CANCELLED', 'AVAILABLE']
    ];

    for (const [from, to] of invalidTransitions) {

        assert.equal(
            canTransitionDelivery(from, to),
            false,
            `Invalid transition: ${from} -> ${to}`
        );
    }

    assert.deepEqual(
        ACTIVE_DELIVERY_STATUSES,
        [
            'ASSIGNED',
            'PICKED_UP',
            'IN_TRANSIT'
        ]
    );

    console.log('[OK] Delivery state machine');

    // ======================================
    // SHIPPER POLICY
    // ======================================

    assert.equal(
        SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES,
        1
    );

    assert.equal(
        SHIPPER_POLICY.SAME_STORE_ONLY,
        true
    );

    assert.equal(
        SHIPPER_POLICY.ALLOW_RELEASE_AFTER_PICKUP,
        false
    );

    assert.equal(
        SHIPPER_GPS_POLICY.UPDATE_INTERVAL_MS,
        5000
    );

    console.log('[OK] Shipper policy');

    // ======================================
    // SOCKET CONSTANTS
    // ======================================

    assert.equal(
        SOCKET_NAMESPACES.SHIPPER,
        '/shipper'
    );

    assert.equal(
        typeof SOCKET_EVENTS.SHIPPER_DELIVERY_AVAILABLE,
        'string'
    );

    assert.equal(
        SOCKET_ROOMS.storeShippers('store001'),
        'store:store001:shippers'
    );

    assert.equal(
        SOCKET_ROOMS.delivery('delivery001'),
        'delivery:delivery001'
    );

    console.log('[OK] Shipper socket constants');

    // ======================================
    // ERROR CODES
    // ======================================

    assert.equal(
        ERROR_CODES.SHIPPER_ALREADY_BUSY,
        'SHIPPER_ALREADY_BUSY'
    );

    assert.equal(
        ERROR_CODES.DELIVERY_ALREADY_ACCEPTED,
        'DELIVERY_ALREADY_ACCEPTED'
    );

    console.log('[OK] Shipper error codes');

    // ======================================
    // MIDDLEWARE EXPORTS
    // ======================================

    const middlewareNames = [

        'shipperOnly',

        'requireShipperProfile',

        'requireActiveShipperStore',

        'requireAvailableShipper',

        'requireOwnDelivery',

        'requireActiveDelivery',

        'requireDeliveryInTransit',

        'requireAvailableDelivery'
    ];

    for (const name of middlewareNames) {

        assert.equal(
            typeof middleware[name],
            'function',
            `Missing middleware: ${name}`
        );
    }

    console.log('[OK] Shipper middleware exports');

    // ======================================
    // ROLE GUARD TEST
    // ======================================

    await middleware.shipperOnly({
        user: {
            role: ROLES.SHIPPER
        }
    });

    await assert.rejects(
        () => middleware.shipperOnly({}),
        error => error.statusCode === 401
    );

    for (const role of [
        ROLES.CUSTOMER,
        ROLES.SUPPORT,
        ROLES.MANAGER
    ]) {

        await assert.rejects(

            () => middleware.shipperOnly({
                user: { role }
            }),

            error => error.statusCode === 403
        );
    }

    console.log('[OK] Shipper role guard');

    console.log(
        '\nSHIPPER PERMISSION CHECK SUCCESSFUL\n'
    );
}

main().catch(error => {

    console.error(
        '\nSHIPPER PERMISSION CHECK FAILED'
    );

    console.error(error);

    process.exitCode = 1;
});
