
'use strict';

const assert = require('node:assert/strict');

const {
    ROLES,
    CLIENT_TYPES
} = require('../constants');

const {
    RefreshToken
} = require('../models');

const validator =
    require('../validators/auth');

const authService =
    require('../services/auth');

const userService =
    require('../services/user');

async function main() {

    console.log(
        '\n===== SHIPPER AUTH CHECK =====\n'
    );

    // ======================================
    // CLIENT TYPES
    // ======================================

    assert.equal(
        CLIENT_TYPES.WEB,
        'WEB'
    );

    assert.equal(
        CLIENT_TYPES.MOBILE,
        'MOBILE'
    );

    console.log('[OK] Client types');

    // ======================================
    // LOGIN VALIDATOR
    // ======================================

    const loginData = {

        email: 'test@example.com',

        password: 'TestPassword123!'
    };

    for (const clientType of [
        'WEB',
        'MOBILE'
    ]) {

        assert.equal(

            validator.loginSchema.safeParse({

                ...loginData,

                clientType

            }).success,

            true
        );
    }

    assert.equal(

        validator.loginSchema.safeParse(
            loginData
        ).success,

        false
    );

    assert.equal(

        validator.loginSchema.safeParse({

            ...loginData,

            clientType: 'UNKNOWN'

        }).success,

        false
    );

    console.log('[OK] Login validator');

    // ======================================
    // REGISTER ROLE INJECTION
    // ======================================

    const registerData = {

        fullName: 'Test Customer',

        email: 'customer@example.com',

        password: 'TestPassword123!'
    };

    assert.equal(

        validator.registerSchema.safeParse(
            registerData
        ).success,

        true
    );

    for (const role of [
        'SHIPPER',
        'MANAGER',
        'SUPPORT'
    ]) {

        assert.equal(

            validator.registerSchema.safeParse({

                ...registerData,

                role

            }).success,

            false
        );
    }

    console.log('[OK] Register role isolation');

    // ======================================
    // REFRESH VALIDATOR
    // ======================================

    const refreshToken = 'A'.repeat(86);

    assert.equal(

        validator.refreshTokenSchema.safeParse({

            refreshToken,

            clientType: 'MOBILE'

        }).success,

        true
    );

    assert.equal(

        validator.refreshTokenSchema.safeParse({

            refreshToken

        }).success,

        false
    );

    assert.equal(

        validator.logoutSchema.safeParse({

            refreshToken

        }).success,

        true
    );

    console.log('[OK] Refresh and logout validators');

    // ======================================
    // GOOGLE LOGIN
    // ======================================

    assert.equal(

        validator.googleLoginSchema.safeParse({

            idToken: 'A'.repeat(100),

            clientType: 'MOBILE'

        }).success,

        true
    );

    assert.equal(

        validator.googleLoginSchema.safeParse({

            idToken: 'A'.repeat(100),

            clientType: 'WEB'

        }).success,

        false
    );

    console.log('[OK] Google login client restriction');

    // ======================================
    // CLIENT ROLE MATRIX
    // ======================================

    const roleMatrix = [

        [ROLES.MANAGER, 'WEB', true],

        [ROLES.SUPPORT, 'WEB', true],

        [ROLES.CUSTOMER, 'MOBILE', true],

        [ROLES.SHIPPER, 'MOBILE', true],

        [ROLES.MANAGER, 'MOBILE', false],

        [ROLES.SUPPORT, 'MOBILE', false],

        [ROLES.CUSTOMER, 'WEB', false],

        [ROLES.SHIPPER, 'WEB', false]
    ];

    for (const [
        role,
        clientType,
        allowed
    ] of roleMatrix) {

        if (allowed) {

            assert.doesNotThrow(() => {

                authService.assertClientAccess(
                    { role },
                    clientType
                );
            });

        } else {

            assert.throws(

                () => authService.assertClientAccess(
                    { role },
                    clientType
                ),

                error => error.statusCode === 403
            );
        }
    }

    console.log('[OK] Client role matrix');

    // ======================================
    // REFRESH TOKEN MODEL
    // ======================================

    assert.ok(
        RefreshToken.schema.path(
            'clientType'
        )
    );

    assert.deepEqual(

        RefreshToken.schema.path(
            'clientType'
        ).enumValues,

        ['WEB', 'MOBILE']
    );

    console.log('[OK] RefreshToken client type');

    // ======================================
    // AUTH SERVICE
    // ======================================

    const authMethods = [

        'assertClientAccess',

        'getShipperIdentity',

        'buildAuthenticatedUser',

        'createSession',

        'register',

        'login',

        'loginWithGoogle',

        'refresh',

        'getProfile'
    ];

    for (const name of authMethods) {

        assert.equal(

            typeof authService[name],

            'function',

            `Missing auth method: ${name}`
        );
    }

    console.log('[OK] Auth service methods');

    // ======================================
    // USER SERVICE
    // ======================================

    const userMethods = [

        'getActorId',

        'createStaff',

        'createShipper',

        'prepareShipperDeactivation',

        'updateStatus',

        'deleteUser'
    ];

    for (const name of userMethods) {

        assert.equal(

            typeof userService[name],

            'function',

            `Missing user method: ${name}`
        );
    }

    console.log('[OK] User service methods');

    // ======================================
    // UNAUTHORIZED SHIPPER CREATION
    // ======================================

    for (const role of [

        ROLES.CUSTOMER,

        ROLES.SUPPORT,

        ROLES.SHIPPER

    ]) {

        await assert.rejects(

            () => userService.createShipper(

                {},

                { role }
            ),

            error => error.statusCode === 403
        );
    }

    console.log('[OK] Shipper creation role guard');

    console.log(
        '\nSHIPPER AUTH CHECK SUCCESSFUL\n'
    );
}

main().catch(error => {

    console.error(
        '\nSHIPPER AUTH CHECK FAILED'
    );

    console.error(error);

    process.exitCode = 1;
});
