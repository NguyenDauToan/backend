
'use strict';

const assert = require('node:assert/strict');

const {
    ShipperProfile,
    Delivery
} = require('../models');

const {
    BaseRepository,
    shipper,
    delivery
} = require('../repositories');

const {
    DELIVERY_STATUS,
    ACTIVE_DELIVERY_STATUSES,
    SHIPPER_VEHICLE_TYPES
} = require('../constants');

const {
    isValidCoordinates
} = require('../utils/geo');

const USER_ID =
    '507f1f77bcf86cd799439011';

const STORE_ID =
    '507f1f77bcf86cd799439012';

const DELIVERY_ID =
    '507f1f77bcf86cd799439013';

const MANAGER_ID =
    '507f1f77bcf86cd799439014';

const transaction = {
    session: {
        inTransaction: () => true
    }
};

let passed = 0;

function pass(name) {
    passed++;
    console.log(`[OK] ${name}`);
}

function assertMethods(
    repository,
    methods
) {
    for (const method of methods) {
        assert.equal(
            typeof repository[method],
            'function',
            `Missing method: ${method}`
        );

        pass(`Method: ${method}`);
    }
}

async function main() {

    console.log(
        '\n===== SHIPPER REPOSITORIES CHECK =====\n'
    );

    // ==========================================
    // CONSTANTS
    // ==========================================

    assert.ok(DELIVERY_STATUS);

    assert.ok(SHIPPER_VEHICLE_TYPES);

    for (const status of [
        'PENDING',
        'AVAILABLE',
        'ASSIGNED',
        'PICKED_UP',
        'IN_TRANSIT',
        'DELIVERED',
        'FAILED',
        'CANCELLED'
    ]) {
        assert.equal(
            DELIVERY_STATUS[status],
            status
        );
    }

    assert.deepEqual(
        [...ACTIVE_DELIVERY_STATUSES].sort(),
        [
            'ASSIGNED',
            'PICKED_UP',
            'IN_TRANSIT'
        ].sort()
    );

    pass('Delivery constants');

    // ==========================================
    // MODELS
    // ==========================================

    assert.ok(
        shipper instanceof BaseRepository
    );

    assert.ok(
        delivery instanceof BaseRepository
    );

    assert.equal(
        shipper.model,
        ShipperProfile
    );

    assert.equal(
        delivery.model,
        Delivery
    );

    pass('Repository model bindings');

    // ==========================================
    // METHODS
    // ==========================================

    assertMethods(shipper, [
        'findByUserId',
        'findByEmployeeCode',
        'findByStoreId',
        'findByActiveDeliveryId',
        'findAvailableShippers',
        'countAvailableShippers',
        'updateProfile',
        'setOnline',
        'setOffline',
        'updateHeartbeat',
        'updateAvailability',
        'claimActiveDelivery',
        'clearActiveDelivery',
        'changeStore',
        'getStoreStatistics'
    ]);

    assertMethods(delivery, [
        'findByOrderId',
        'findByTrackingCode',
        'findByShipperId',
        'findOwnedDelivery',
        'findActiveByShipperId',
        'hasUnresolvedDelivery',
        'findAvailableByStore',
        'countAvailableByStore',
        'markAvailable',
        'acceptDelivery',
        'releaseDelivery',
        'pickupDelivery',
        'startDelivery',
        'completeDelivery',
        'failDelivery',
        'cancelBeforePickup',
        'cancelAfterReturn',
        'updateLocation',
        'findPendingCod',
        'reconcileCod',
        'getHistory',
        'getStatistics'
    ]);

    // ==========================================
    // INVALID INPUT
    // ==========================================

    await assert.rejects(
        shipper.findByUserId('invalid-id'),
        /Invalid userId/
    );

    pass('Invalid shipper ID rejected');

    await assert.rejects(
        delivery.findByOrderId('invalid-id'),
        /Invalid orderId/
    );

    pass('Invalid order ID rejected');

    await assert.rejects(
        shipper.updateAvailability(
            USER_ID,
            'true'
        ),
        /boolean/
    );

    pass('Invalid availability rejected');

    // ==========================================
    // TRANSACTION REQUIREMENT
    // ==========================================

    await assert.rejects(
        shipper.claimActiveDelivery(
            USER_ID,
            STORE_ID,
            DELIVERY_ID
        ),
        /transaction/
    );

    pass('Shipper claim requires transaction');

    await assert.rejects(
        delivery.acceptDelivery(
            DELIVERY_ID,
            STORE_ID,
            USER_ID
        ),
        /transaction/
    );

    pass('Delivery acceptance requires transaction');

    await assert.rejects(
        delivery.completeDelivery(
            DELIVERY_ID,
            USER_ID
        ),
        /transaction/
    );

    pass('Delivery completion requires transaction');

    // ==========================================
    // MOCK ATOMIC UPDATES
    // ==========================================

    const originalShipperUpdate =
        shipper.updateOne;

    const originalDeliveryUpdate =
        delivery.updateOne;

    shipper.updateOne = async (
        filter,
        update,
        options
    ) => ({
        filter,
        update,
        options
    });

    delivery.updateOne = async (
        filter,
        update,
        options
    ) => ({
        filter,
        update,
        options
    });

    try {

        const claim =
            await shipper.claimActiveDelivery(
                USER_ID,
                STORE_ID,
                DELIVERY_ID,
                transaction
            );

        assert.equal(
            claim.filter.activeDeliveryId,
            null
        );

        assert.equal(
            claim.filter.isOnline,
            true
        );

        assert.equal(
            claim.filter.isAvailable,
            true
        );

        assert.equal(
            claim.filter.storeId,
            STORE_ID
        );

        assert.equal(
            claim.update.$set.activeDeliveryId,
            DELIVERY_ID
        );

        assert.equal(
            claim.update.$set.isAvailable,
            false
        );

        assert.equal(
            claim.update.$inc.__v,
            1
        );

        assert.equal(
            claim.options.session,
            transaction.session
        );

        pass('Atomic shipper claim filter');

        // ======================================
        // OFFLINE PRESERVES ACTIVE DELIVERY
        // ======================================

        const offline =
            await shipper.setOffline(USER_ID);

        assert.equal(
            offline.update.$set.isOnline,
            false
        );

        assert.equal(
            offline.update.$set.isAvailable,
            false
        );

        assert.equal(
            Object.hasOwn(
                offline.update.$set,
                'activeDeliveryId'
            ),
            false
        );

        pass('Offline preserves active delivery');

        // ======================================
        // CLEAR DELIVERY
        // ======================================

        const clear =
            await shipper.clearActiveDelivery(
                USER_ID,
                DELIVERY_ID,
                transaction
            );

        assert.equal(
            clear.filter.activeDeliveryId,
            DELIVERY_ID
        );

        assert.equal(
            clear.update.$set.activeDeliveryId,
            null
        );

        pass('Clear requires matching delivery');

        // ======================================
        // ACCEPT DELIVERY
        // ======================================

        const accept =
            await delivery.acceptDelivery(
                DELIVERY_ID,
                STORE_ID,
                USER_ID,
                {
                    name: 'Shipper Test'
                },
                transaction
            );

        assert.equal(
            accept.filter.status,
            DELIVERY_STATUS.AVAILABLE
        );

        assert.equal(
            accept.filter.shipperId,
            null
        );

        assert.equal(
            accept.filter.storeId,
            STORE_ID
        );

        assert.equal(
            accept.update.$set.shipperId,
            USER_ID
        );

        assert.equal(
            accept.update.$set.status,
            DELIVERY_STATUS.ASSIGNED
        );

        pass('Atomic delivery acceptance filter');

        // ======================================
        // RELEASE DELIVERY
        // ======================================

        const release =
            await delivery.releaseDelivery(
                DELIVERY_ID,
                USER_ID,
                transaction
            );

        assert.equal(
            release.filter.status,
            DELIVERY_STATUS.ASSIGNED
        );

        assert.equal(
            release.filter.pickedUpAt,
            null
        );

        assert.equal(
            release.update.$set.shipperId,
            null
        );

        assert.equal(
            release.update.$set.status,
            DELIVERY_STATUS.AVAILABLE
        );

        assert.equal(
            release.update.$inc.releaseCount,
            1
        );

        pass('Release allowed before pickup only');

        // ======================================
        // PICKUP DELIVERY
        // ======================================

        const pickup =
            await delivery.pickupDelivery(
                DELIVERY_ID,
                USER_ID,
                transaction
            );

        assert.equal(
            pickup.filter.status,
            DELIVERY_STATUS.ASSIGNED
        );

        assert.equal(
            pickup.update.$set.status,
            DELIVERY_STATUS.PICKED_UP
        );

        pass('Pickup transition');

        // ======================================
        // START DELIVERY
        // ======================================

        const start =
            await delivery.startDelivery(
                DELIVERY_ID,
                USER_ID,
                transaction
            );

        assert.equal(
            start.filter.status,
            DELIVERY_STATUS.PICKED_UP
        );

        assert.equal(
            start.update.$set.status,
            DELIVERY_STATUS.IN_TRANSIT
        );

        pass('Start delivery transition');

        // ======================================
        // COMPLETE DELIVERY
        // ======================================

        const complete =
            await delivery.completeDelivery(
                DELIVERY_ID,
                USER_ID,
                {
                    codCollectedAmount: 150000
                },
                transaction
            );

        assert.equal(
            complete.filter.status,
            DELIVERY_STATUS.IN_TRANSIT
        );

        assert.equal(
            complete.update.$set.status,
            DELIVERY_STATUS.DELIVERED
        );

        assert.equal(
            complete.update.$set.codCollectedAmount,
            150000
        );

        assert.ok(
            complete.update.$set.codReportedAt
                instanceof Date
        );

        pass('Delivery completion and COD report');

        // ======================================
        // INVALID COD
        // ======================================

        await assert.rejects(
            delivery.completeDelivery(
                DELIVERY_ID,
                USER_ID,
                {
                    codCollectedAmount: -100
                },
                transaction
            ),
            /Invalid COD/
        );

        pass('Negative COD rejected');

        // ======================================
        // GPS
        // ======================================

        assert.equal(
            isValidCoordinates(
                10.7769,
                106.7009
            ),
            true
        );

        const recordedAt = new Date();

        const location =
            await delivery.updateLocation(
                DELIVERY_ID,
                USER_ID,
                {
                    latitude: 10.7769,
                    longitude: 106.7009
                },
                recordedAt
            );

        assert.deepEqual(
            location.update.$set.currentLocation,
            {
                type: 'Point',

                coordinates: [
                    106.7009,
                    10.7769
                ]
            }
        );

        assert.equal(
            location.filter.$or[1]
                .lastLocationUpdatedAt.$lt,
            recordedAt
        );

        pass('GPS GeoJSON and timestamp filter');

        await assert.rejects(
            delivery.updateLocation(
                DELIVERY_ID,
                USER_ID,
                {
                    latitude: 100,
                    longitude: 106
                }
            ),
            /Invalid GPS/
        );

        pass('Invalid GPS rejected');

        // ======================================
        // FAILED DELIVERY
        // ======================================

        const failed =
            await delivery.failDelivery(
                DELIVERY_ID,
                USER_ID,
                'CUSTOMER_UNREACHABLE',
                transaction
            );

        assert.equal(
            failed.update.$set.status,
            DELIVERY_STATUS.FAILED
        );

        assert.equal(
            Object.hasOwn(
                failed.update.$set,
                'shipperId'
            ),
            false
        );

        pass('Failed delivery preserves ownership');

        // ======================================
        // COD RECONCILIATION
        // ======================================

        const cod =
            await delivery.reconcileCod(
                DELIVERY_ID,
                MANAGER_ID,
                150000,
                transaction
            );

        assert.equal(
            cod.filter.codReconciledAt,
            null
        );

        assert.equal(
            cod.filter.codCollectedAmount,
            150000
        );

        assert.equal(
            cod.update.$set.codReconciledBy,
            MANAGER_ID
        );

        pass('Atomic COD reconciliation filter');

    } finally {
        shipper.updateOne =
            originalShipperUpdate;

        delivery.updateOne =
            originalDeliveryUpdate;
    }

    // ==========================================
    // SUMMARY
    // ==========================================

    console.log('\n================================');
    console.log(`Passed: ${passed}`);
    console.log('SHIPPER REPOSITORIES SUCCESSFUL');
    console.log('================================');
}

main().catch(error => {
    console.error(
        '\nSHIPPER REPOSITORIES FAILED'
    );

    console.error(error);

    process.exitCode = 1;
});
