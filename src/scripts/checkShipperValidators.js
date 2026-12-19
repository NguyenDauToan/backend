
'use strict';

const assert = require('node:assert/strict');

const {
    ROLES,
    SHIPPER_VEHICLE_TYPES
} = require('../constants');

const {
    createStaffSchema,
    createShipperSchema,
    userListQuerySchema
} = require('../validators/user');

function main() {

    console.log(
        '\n===== SHIPPER VALIDATORS CHECK =====\n'
    );

    const baseData = {

        fullName: 'Test Employee',

        email: 'employee@example.com',

        password: 'TestPassword123!'
    };

    const shipperData = {

        ...baseData,

        role: ROLES.SHIPPER,

        employeeCode: 'SHP001',

        storeId: '507f1f77bcf86cd799439011'
    };

    // ======================================
    // CREATE MANAGER
    // ======================================

    assert.equal(

        createStaffSchema.safeParse({

            ...baseData,

            role: ROLES.MANAGER

        }).success,

        true
    );

    console.log('[OK] Create Manager');

    // ======================================
    // CREATE SUPPORT
    // ======================================

    assert.equal(

        createStaffSchema.safeParse({

            ...baseData,

            role: ROLES.SUPPORT

        }).success,

        true
    );

    console.log('[OK] Create Support');

    // ======================================
    // CREATE SHIPPER
    // ======================================

    const shipperResult =
        createStaffSchema.safeParse(
            shipperData
        );

    assert.equal(
        shipperResult.success,
        true
    );

    assert.equal(

        createShipperSchema.safeParse(
            shipperData
        ).success,

        true
    );

    assert.equal(

        shipperResult.data.vehicleType,

        SHIPPER_VEHICLE_TYPES.MOTORBIKE
    );

    console.log('[OK] Create Shipper');

    console.log('[OK] Default vehicle type');

    // ======================================
    // REQUIRED STORE ID
    // ======================================

    const {
        storeId,
        ...withoutStore
    } = shipperData;

    assert.equal(

        createStaffSchema.safeParse(
            withoutStore
        ).success,

        false
    );

    console.log('[OK] Required store ID');

    // ======================================
    // INVALID STORE ID
    // ======================================

    assert.equal(

        createStaffSchema.safeParse({

            ...shipperData,

            storeId: 'invalid-id'

        }).success,

        false
    );

    console.log('[OK] Invalid store ID rejected');

    // ======================================
    // REQUIRED EMPLOYEE CODE
    // ======================================

    const {
        employeeCode,
        ...withoutEmployeeCode
    } = shipperData;

    assert.equal(

        createStaffSchema.safeParse(
            withoutEmployeeCode
        ).success,

        false
    );

    console.log('[OK] Required employee code');

    // ======================================
    // NORMALIZE EMPLOYEE CODE
    // ======================================

    const normalized =
        createStaffSchema.parse({

            ...shipperData,

            employeeCode: ' shp002 '
        });

    assert.equal(

        normalized.employeeCode,

        'SHP002'
    );

    console.log('[OK] Employee code normalization');

    // ======================================
    // INVALID EMPLOYEE CODE
    // ======================================

    assert.equal(

        createStaffSchema.safeParse({

            ...shipperData,

            employeeCode: 'SHP@001'

        }).success,

        false
    );

    console.log('[OK] Invalid employee code rejected');

    // ======================================
    // VEHICLE TYPES
    // ======================================

    for (
        const vehicleType of
        Object.values(SHIPPER_VEHICLE_TYPES)
    ) {

        assert.equal(

            createStaffSchema.safeParse({

                ...shipperData,

                vehicleType

            }).success,

            true
        );
    }

    assert.equal(

        createStaffSchema.safeParse({

            ...shipperData,

            vehicleType: 'AIRPLANE'

        }).success,

        false
    );

    console.log('[OK] Vehicle types');

    // ======================================
    // LICENSE PLATE
    // ======================================

    const vehicleResult =
        createStaffSchema.parse({

            ...shipperData,

            licensePlate: '59a1-12345'
        });

    assert.equal(

        vehicleResult.licensePlate,

        '59A1-12345'
    );

    console.log('[OK] License plate');

    // ======================================
    // CUSTOMER ROLE REJECTED
    // ======================================

    assert.equal(

        createStaffSchema.safeParse({

            ...baseData,

            role: ROLES.CUSTOMER

        }).success,

        false
    );

    console.log('[OK] Customer role rejected');

    // ======================================
    // UNKNOWN ROLE REJECTED
    // ======================================

    assert.equal(

        createStaffSchema.safeParse({

            ...baseData,

            role: 'ADMIN'

        }).success,

        false
    );

    console.log('[OK] Unknown role rejected');

    // ======================================
    // PROTECTED FIELD INJECTION
    // ======================================

    const protectedFields = {

        isOnline: true,

        isAvailable: true,

        activeDeliveryId:
            '507f1f77bcf86cd799439012',

        createdBy:
            '507f1f77bcf86cd799439013',

        status: 'ACTIVE',

        passwordHash: 'fake-hash',

        authProviders: ['GOOGLE'],

        googleId: 'fake-google-id'
    };

    for (
        const [key, value] of
        Object.entries(protectedFields)
    ) {

        assert.equal(

            createStaffSchema.safeParse({

                ...shipperData,

                [key]: value

            }).success,

            false,

            `Protected field accepted: ${key}`
        );
    }

    console.log('[OK] Protected field injection rejected');

    // ======================================
    // STAFF ROLE FIELD ISOLATION
    // ======================================

    for (const role of [

        ROLES.MANAGER,

        ROLES.SUPPORT

    ]) {

        assert.equal(

            createStaffSchema.safeParse({

                ...shipperData,

                role

            }).success,

            false
        );
    }

    console.log('[OK] Staff role field isolation');

    // ======================================
    // USER LIST FILTER
    // ======================================

    const listResult =
        userListQuerySchema.safeParse({

            page: '1',

            limit: '20',

            role: ROLES.SHIPPER
        });

    assert.ok(

        listResult.success,

        listResult.success
            ? undefined
            : JSON.stringify(
                listResult.error.issues,
                null,
                2
            )
    );


    console.log('[OK] Shipper list filter');

    console.log(
        '\nSHIPPER VALIDATORS CHECK SUCCESSFUL\n'
    );
}

try {

    main();

} catch (error) {

    console.error(
        '\nSHIPPER VALIDATORS CHECK FAILED'
    );

    console.error(error);

    process.exitCode = 1;
}
