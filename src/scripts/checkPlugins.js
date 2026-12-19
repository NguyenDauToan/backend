
'use strict';

const assert = require('node:assert/strict');

const Fastify = require('fastify');

const config = require('../config');

const {
    initializeDatabase,
    shutdownDatabase
} = require('../database');

const registerPlugins = require('../plugins');

async function main() {

    let app;

    try {

        console.log(
            '\nInitializing database...'
        );

        await initializeDatabase();

        app = Fastify({
            logger: false
        });

        console.log(
            '\nRegistering plugins...'
        );

        await registerPlugins(app);

        // Temporary test route
        app.get('/plugin-test', async () => {

            return {
                success: true
            };
        });

        // JWT test route
        app.get('/plugin-test/auth', async request => {

            await request.jwtVerify();

            return {
                success: true,
                user: request.user
            };
        });

        await app.ready();

        // =====================================
        // TEST JWT
        // =====================================

        assert.equal(
            typeof app.jwt?.sign,
            'function'
        );

        assert.equal(
            typeof app.jwt?.verify,
            'function'
        );

        const token = app.jwt.sign({

            sub: '507f1f77bcf86cd799439011',

            role: 'CUSTOMER',

            type: 'access'
        });

        const decoded = app.jwt.verify(token);

        assert.equal(
            decoded.role,
            'CUSTOMER'
        );

        console.log('[OK] JWT sign and verify');

        // =====================================
        // TEST HTTP
        // =====================================

        const response = await app.inject({

            method: 'GET',

            url: '/plugin-test'
        });

        assert.equal(
            response.statusCode,
            200
        );

        console.log('[OK] HTTP response');

        // =====================================
        // TEST HELMET
        // =====================================

        assert.equal(

            response.headers[
                'x-content-type-options'
            ],

            'nosniff'
        );

        console.log('[OK] Helmet headers');

        // =====================================
        // TEST RATE LIMIT
        // =====================================

        assert.ok(

            response.headers[
                'x-ratelimit-limit'
            ] !== undefined
        );

        console.log('[OK] Rate limit headers');

        // =====================================
        // TEST JWT REQUEST
        // =====================================

        const authResponse = await app.inject({

            method: 'GET',

            url: '/plugin-test/auth',

            headers: {

                authorization:
                    `Bearer ${token}`
            }
        });

        assert.equal(
            authResponse.statusCode,
            200
        );

        console.log('[OK] Authenticated request');

        // =====================================
        // TEST UNAUTHORIZED REQUEST
        // =====================================

        const unauthorizedResponse =
            await app.inject({

                method: 'GET',

                url: '/plugin-test/auth'
            });

        assert.equal(
            unauthorizedResponse.statusCode,
            401
        );

        console.log('[OK] Unauthorized request');

        // =====================================
        // TEST MULTIPART
        // =====================================

        assert.equal(

            app.hasRequestDecorator(
                'isMultipart'
            ),

            true
        );

        console.log('[OK] Multipart registered');

        // =====================================
        // SUMMARY
        // =====================================

        console.log('\n========================');

        console.log('PLUGIN CHECK SUCCESSFUL');

        console.log('========================');

        console.log({

            app: config.app.name,

            environment: config.app.environment,

            jwt: 'OK',

            helmet: 'OK',

            rateLimit: 'OK',

            multipart: 'OK'
        });

    } finally {

        try {

            if (app) {
                await app.close();
            }

        } finally {

            await shutdownDatabase();
        }
    }
}

main().catch(error => {

    console.error(
        '\nPlugin check failed:',
        error
    );

    process.exitCode = 1;
});
