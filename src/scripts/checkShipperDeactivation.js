
'use strict';

const assert = require('node:assert/strict');

const {
    ShipperProfile
} = require('../models');

const {
    SHIPPER_POLICY,
    ACTIVE_DELIVERY_STATUSES
} = require('../constants');

const USER_ID =
    '507f1f77bcf86cd799439011';

const STORE_ID =
    '507f1f77bcf86cd799439012';

const MANAGER_ID =
    '507f1f77bcf86cd799439013';

const DELIVERY_IDS = [
    '507f1f77bcf86cd799439021',
    '507f1f77bcf86cd799439022',
    '507f1f77bcf86cd799439023'
];

let passed = 0;

function pass(name) {

    passed++;

    console.log(`[OK] ${name}`);
}

function createProfile(data = {}) {

    return new ShipperProfile({

        userId: USER_ID,

        employeeCode: 'SHP_TEST_001',

        storeId: STORE_ID,

        vehicleType: 'MOTORBIKE',

        createdBy: MANAGER_ID,

        isOnline: true,

        isAvailable: true,

        activeDeliveryIds: [],

        maxActiveDeliveries: 5,

        ...data
    });
}

async function main() {

    console.log(
        '\n===== SHIPPER MULTI-ORDER MODEL CHECK =====\n'
    );

    // ==========================================
    // DEFAULT CAPACITY
    // ==========================================

    assert.equal(
        SHIPPER_POLICY.DEFAULT_MAX_ACTIVE_DELIVERIES,
        5
    );

    assert.equal(
        SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES,
        20
    );

    pass('Multi-order capacity policy');

    // ==========================================
    // EMPTY DELIVERY LIST
    // ==========================================

    const empty = createProfile();

    await empty.validate();

    assert.equal(
        empty.activeDeliveryCount,
        0
    );

    assert.equal(
        empty.remainingCapacity,
        5
    );

    assert.equal(
        empty.isDelivering,
        false
    );

    assert.equal(
        empty.canAcceptDelivery,
        true
    );

    pass('Empty delivery list');

    // ==========================================
    // MULTIPLE DELIVERIES
    // ==========================================

    const multiple = createProfile({

        activeDeliveryIds: DELIVERY_IDS
    });

    await multiple.validate();

    assert.equal(
        multiple.activeDeliveryCount,
        3
    );

    assert.equal(
        multiple.remainingCapacity,
        2
    );

    assert.equal(
        multiple.isDelivering,
        true
    );

    assert.equal(
        multiple.canAcceptDelivery,
        true
    );

    pass('Multiple active deliveries');

    // ==========================================
    // FULL CAPACITY
    // ==========================================

    const full = createProfile({

        activeDeliveryIds: DELIVERY_IDS,

        maxActiveDeliveries: 3
    });

    await full.validate();

    assert.equal(
        full.remainingCapacity,
        0
    );

    assert.equal(
        full.canAcceptDelivery,
        false
    );

    pass('Full capacity prevents acceptance');

    // ==========================================
    // CAPACITY EXCEEDED
    // ==========================================

    const exceeded = createProfile({

        activeDeliveryIds: DELIVERY_IDS,

        maxActiveDeliveries: 2
    });

    await assert.rejects(
        exceeded.validate(),
        /Maximum active deliveries exceeded/
    );

    pass('Capacity exceeded rejected');

    // ==========================================
    // DUPLICATE DELIVERY
    // ==========================================

    const duplicate = createProfile({

        activeDeliveryIds: [
            DELIVERY_IDS[0],
            DELIVERY_IDS[0]
        ]
    });

    await assert.rejects(
        duplicate.validate(),
        /Invalid active delivery list/
    );

    pass('Duplicate delivery rejected');

    // ==========================================
    // OFFLINE WITH ACTIVE DELIVERIES
    // ==========================================

    const offline = createProfile({

        isOnline: false,

        isAvailable: false,

        activeDeliveryIds: DELIVERY_IDS
    });

    await offline.validate();

    assert.equal(
        offline.activeDeliveryCount,
        3
    );

    assert.equal(
        offline.isDelivering,
        true
    );

    assert.equal(
        offline.canAcceptDelivery,
        false
    );

    pass('Offline preserves active deliveries');

    // ==========================================
    // INVALID OFFLINE AVAILABILITY
    // ==========================================

    const invalidOffline = createProfile({

        isOnline: false,

        isAvailable: true
    });

    await assert.rejects(
        invalidOffline.validate(),
        /Offline shipper cannot accept deliveries/
    );

    pass('Offline availability rejected');

    // ==========================================
    // RELEASE ONE DELIVERY
    // ==========================================

    multiple.activeDeliveryIds.pull(
        DELIVERY_IDS[0]
    );

    await multiple.validate();

    assert.equal(
        multiple.activeDeliveryCount,
        2
    );

    assert.equal(
        multiple.remainingCapacity,
        3
    );

    pass('Release one delivery preserves others');

    // ==========================================
    // UNRESOLVED STATUSES
    // ==========================================

    const unresolvedStatuses = [
        ...ACTIVE_DELIVERY_STATUSES,
        'FAILED'
    ];

    for (const status of [
        'ASSIGNED',
        'PICKED_UP',
        'IN_TRANSIT',
        'FAILED'
    ]) {

        assert.ok(
            unresolvedStatuses.includes(status)
        );
    }

    pass('Unresolved delivery statuses');

    console.log('\n================================');

    console.log(`Passed: ${passed}`);

    console.log(
        'SHIPPER MULTI-ORDER MODEL SUCCESSFUL'
    );

    console.log('================================');
}

main().catch(error => {

    console.error(
        '\nSHIPPER MULTI-ORDER MODEL FAILED'
    );

    console.error(error);

    process.exitCode = 1;
});
