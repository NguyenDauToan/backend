
'use strict';

const assert = require('node:assert/strict');

const mongoose = require('mongoose');

const models = require('../models');

const {
    User,
    ShipperProfile,
    Delivery,
    DeviceToken,
    AuditLog
} = models;

async function main() {

    console.log(
        '\n========== SHIPPER MODEL CHECK ==========\n'
    );

    // ======================================
    // MODEL COUNT
    // ======================================

    assert.equal(
        Object.keys(models).length,
        25,
        'Expected 25 models'
    );

    console.log('[OK] Total models: 25');

    // ======================================
    // USER ROLE
    // ======================================

    assert.ok(
        User.schema.path('role')
            .enumValues.includes('SHIPPER')
    );

    console.log('[OK] User SHIPPER role');

    // ======================================
    // SHIPPER PROFILE
    // ======================================

    assert.equal(
        ShipperProfile.schema.path('userId')
            .options.ref,
        'User'
    );

    assert.equal(
        ShipperProfile.schema.path('storeId')
            .options.ref,
        'Store'
    );

    assert.equal(
        ShipperProfile.schema.path(
            'activeDeliveryId'
        ).options.ref,
        'Delivery'
    );

    console.log('[OK] ShipperProfile relations');

    // ======================================
    // DELIVERY
    // ======================================

    assert.ok(
        Delivery.schema.path('status')
            .enumValues.includes('AVAILABLE')
    );

    assert.equal(
        Delivery.schema.path('shipperId')
            .options.ref,
        'User'
    );

    console.log('[OK] Delivery SHIPPER fields');

    // ======================================
    // DEVICE TOKEN
    // ======================================

    assert.ok(
        DeviceToken.schema.path('appType')
            .enumValues.includes('SHIPPER')
    );

    console.log('[OK] DeviceToken SHIPPER type');

    // ======================================
    // AUDIT LOG
    // ======================================

    assert.ok(
        AuditLog.schema.path('role')
            .enumValues.includes('SHIPPER')
    );

    assert.ok(
        AuditLog.schema.path('role')
            .enumValues.includes('SYSTEM')
    );

    console.log('[OK] AuditLog roles');

    // ======================================
    // UNIQUE ACTIVE DELIVERY INDEX
    // ======================================

    const activeDeliveryIndex =
        Delivery.schema.indexes().find(
            ([fields, options]) =>
                fields.shipperId === 1 &&
                options.name ===
                    'unique_active_shipper_delivery'
        );

    assert.ok(
        activeDeliveryIndex,
        'Active delivery index missing'
    );

    assert.equal(
        activeDeliveryIndex[1].unique,
        true
    );

    assert.deepEqual(
        activeDeliveryIndex[1]
            .partialFilterExpression
            .status.$in,

        [
            'ASSIGNED',
            'PICKED_UP',
            'IN_TRANSIT'
        ]
    );

    console.log('[OK] Unique active delivery index');

    // ======================================
    // VALIDATION TEST
    // ======================================

    const userId = new mongoose.Types.ObjectId();

    const storeId = new mongoose.Types.ObjectId();

    const managerId = new mongoose.Types.ObjectId();

    const profile = new ShipperProfile({
        userId,
        storeId,
        createdBy: managerId,
        employeeCode: 'SHIPPER001'
    });

    await profile.validate();

    assert.equal(profile.isOnline, false);

    assert.equal(profile.isAvailable, false);

    console.log('[OK] ShipperProfile default values');

    // Offline shipper cannot accept deliveries

    profile.isAvailable = true;

    await assert.rejects(
        () => profile.validate(),
        /Offline shipper cannot accept deliveries/
    );

    console.log('[OK] Offline validation');

    // Busy shipper cannot accept another delivery

    profile.isOnline = true;

    profile.activeDeliveryId =
        new mongoose.Types.ObjectId();

    await assert.rejects(
        () => profile.validate(),
        /Shipper already has an active delivery/
    );

    console.log('[OK] Active delivery validation');

    // Available delivery cannot have a shipper

    const delivery = new Delivery({
        orderId: new mongoose.Types.ObjectId(),
        storeId,
        shipperId: userId,
        trackingCode: 'TEST-DELIVERY-001',
        shippingFee: 15000,
        status: 'AVAILABLE'
    });

    await assert.rejects(
        () => delivery.validate(),
        /Available delivery cannot have a shipper/
    );

    console.log('[OK] Delivery ownership validation');

    // System audit log does not require userId

    const audit = new AuditLog({
        role: 'SYSTEM',
        action: 'TEST_ACTION',
        resource: 'Delivery'
    });

    await audit.validate();

    console.log('[OK] System audit validation');

    console.log(
        '\nSHIPPER MODEL CHECK SUCCESSFUL\n'
    );
}

main().catch((error) => {

    console.error(
        '\nSHIPPER MODEL CHECK FAILED'
    );

    console.error(error);

    process.exitCode = 1;
});
