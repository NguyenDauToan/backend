
'use strict';

const assert = require('node:assert/strict');

const mongoose = require('mongoose');

const shipperService =
    require('../services/shipper');

const {
    ROLES,
    SHIPPER_POLICY
} = require('../constants');

let passed = 0;

function pass(name) {

    passed++;

    console.log(`[OK] ${name}`);
}

function createProfile(overrides = {}) {

    return {

        _id: new mongoose.Types.ObjectId(),

        userId: new mongoose.Types.ObjectId(),

        storeId: new mongoose.Types.ObjectId(),

        employeeCode: 'SHP_TEST_001',

        vehicleType: 'MOTORBIKE',

        isOnline: true,

        isAvailable: true,

        activeDeliveryIds: [],

        maxActiveDeliveries:
            SHIPPER_POLICY.DEFAULT_MAX_ACTIVE_DELIVERIES,

        ...overrides
    };
}

async function main() {

    console.log(
        '\n===== SHIPPER SERVICE CHECK =====\n'
    );

    // ==========================================
    // CHECK SERVICE METHODS
    // ==========================================

    const methods = [

        'getProfile',

        'getCapacity',

        'setOnline',

        'setOffline',

        'updateAvailability',

        'heartbeat',

        'getAvailableDeliveries',

        'getActiveDeliveries',

        'getHistory',

        'getStatistics',

        'getShippers',

        'getShipperById',

        'updateProfile',

        'updateCapacity',

        'changeStore',

        'getStoreStatistics'
    ];

    for (const method of methods) {

        assert.equal(
            typeof shipperService[method],
            'function'
        );

        pass(`Method ${method}`);
    }

    // ==========================================
    // CHECK SHIPPER ROLE
    // ==========================================

    const userId =
        new mongoose.Types.ObjectId();

    assert.equal(

        shipperService.assertShipper({

            id: userId,

            role: ROLES.SHIPPER
        }),

        String(userId)
    );

    pass('Shipper role accepted');

    assert.throws(

        () => shipperService.assertShipper({

            id: userId,

            role: ROLES.CUSTOMER
        }),

        /Yêu cầu quyền Shipper/
    );

    pass('Customer role rejected');

    assert.throws(

        () => shipperService.assertManager({

            id: userId,

            role: ROLES.SHIPPER
        }),

        /Yêu cầu quyền quản lý/
    );

    pass('Shipper cannot access manager service');

    // ==========================================
    // CHECK CAPACITY
    // ==========================================

    const store = {
        isActive: true
    };

    const empty =
        shipperService.serializeProfile(
            createProfile(),
            store
        );

    assert.equal(
        empty.activeDeliveryCount,
        0
    );

    assert.equal(
        empty.remainingCapacity,
        5
    );

    assert.equal(
        empty.canAcceptDelivery,
        true
    );

    pass('Empty delivery capacity');

    const deliveryIds = Array.from(

        { length: 5 },

        () => new mongoose.Types.ObjectId()
    );

    const multiple =
        shipperService.serializeProfile(

            createProfile({

                activeDeliveryIds:
                    deliveryIds.slice(0, 3)
            }),

            store
        );

    assert.equal(
        multiple.activeDeliveryCount,
        3
    );

    assert.equal(
        multiple.remainingCapacity,
        2
    );

    assert.equal(
        multiple.canAcceptDelivery,
        true
    );

    pass('Multiple active deliveries');

    const full =
        shipperService.serializeProfile(

            createProfile({

                activeDeliveryIds:
                    deliveryIds
            }),

            store
        );

    assert.equal(
        full.remainingCapacity,
        0
    );

    assert.equal(
        full.canAcceptDelivery,
        false
    );

    pass('Full capacity rejected');

    const offline =
        shipperService.serializeProfile(

            createProfile({

                isOnline: false,

                isAvailable: false,

                activeDeliveryIds:
                    deliveryIds
            }),

            store
        );

    assert.equal(
        offline.activeDeliveryCount,
        5
    );

    assert.equal(
        offline.canAcceptDelivery,
        false
    );

    pass('Offline preserves deliveries');

    const inactiveStore =
        shipperService.serializeProfile(

            createProfile(),

            {
                isActive: false
            }
        );

    assert.equal(
        inactiveStore.canAcceptDelivery,
        false
    );

    pass('Inactive store cannot accept deliveries');

    assert.throws(

        () => shipperService.serializeProfile(

            createProfile({

                activeDeliveryIds: [
                    deliveryIds[0],
                    deliveryIds[0]
                ]
            }),

            store
        ),

        /Invalid active delivery list/
    );

    pass('Duplicate delivery IDs rejected');

    assert.throws(

        () => shipperService.serializeProfile(

            createProfile({

                maxActiveDeliveries: 2,

                activeDeliveryIds:
                    deliveryIds
            }),

            store
        ),

        /Invalid active delivery list/
    );

    pass('Exceeded capacity rejected');

    // ==========================================
    // CHECK PAGINATION
    // ==========================================

    assert.deepEqual(

        shipperService.getPagination({

            page: 1,

            limit: 20
        }),

        {
            page: 1,
            limit: 20
        }
    );

    pass('Valid pagination');

    assert.throws(

        () => shipperService.getPagination({

            page: 0,

            limit: 20
        }),

        /phân trang không hợp lệ/
    );

    pass('Invalid pagination rejected');

    // ==========================================
    // CHECK DATE FILTERS
    // ==========================================

    const dates =
        shipperService.getDateFilters({

            from: '2026-12-01',

            to: '2027-01-01'
        });

    assert.ok(
        dates.from instanceof Date
    );

    assert.ok(
        dates.to instanceof Date
    );

    pass('Valid date filters');

    assert.throws(

        () => shipperService.getDateFilters({

            from: 'invalid-date'
        }),

        /không hợp lệ/
    );

    pass('Invalid date rejected');

    assert.throws(

        () => shipperService.getDateFilters({

            from: '2027-01-01',

            to: '2026-12-01'
        }),

        /Khoảng thời gian không hợp lệ/
    );

    pass('Invalid date range rejected');

    console.log('\n================================');

    console.log(`Passed: ${passed}`);

    console.log(
        'SHIPPER SERVICE CHECK SUCCESSFUL'
    );

    console.log('================================');
}

main().catch(error => {

    console.error(
        '\nSHIPPER SERVICE CHECK FAILED'
    );

    console.error(error);

    process.exitCode = 1;
});
