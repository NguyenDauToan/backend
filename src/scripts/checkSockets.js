
'use strict';

const assert = require('node:assert/strict');

const Fastify = require('fastify');

const {
    io: createClient
} = require('socket.io-client');

const {
    generateObjectId
} = require('../utils/objectId');

const {
    initializeDatabase,
    shutdownDatabase
} = require('../database');

const registerPlugins = require('../plugins');

const {
    initializeSocketServer,
    shutdownSocketServer,
    isSocketInitialized
} = require('../sockets');

const {
    SOCKET_NAMESPACES
} = require('../constants');

function expectConnectionRejected(
    url,
    namespace,
    token
) {

    return new Promise((resolve, reject) => {

        const socket = createClient(
            `${url}${namespace}`,
            {
                path: '/socket.io',

                transports: ['websocket'],

                auth: {
                    token
                },

                autoConnect: false,

                reconnection: false,

                timeout: 5000,

                forceNew: true
            }
        );

        const timer = setTimeout(() => {

            socket.close();

            reject(
                new Error('Socket test timed out')
            );

        }, 8000);

        function cleanup() {

            clearTimeout(timer);

            socket.close();
        }

        socket.once('connect', () => {

            cleanup();

            reject(
                new Error(
                    'Unauthorized socket connection was accepted'
                )
            );
        });

        socket.once('connect_error', error => {

            cleanup();

            if (!error.data?.code) {

                return reject(
                    new Error(
                        `Unexpected connection error: ${error.message}`
                    )
                );
            }

            resolve(error);
        });

        socket.connect();
    });
}

async function main() {

    let app;

    try {

        await initializeDatabase();

        app = Fastify({
            logger: false
        });

        await registerPlugins(app);

        await app.ready();

        const io =
            await initializeSocketServer(app);

        const url = await app.listen({

            host: '127.0.0.1',

            port: 0
        });

        assert.equal(
            isSocketInitialized(),
            true
        );

        console.log('[OK] Socket.IO initialized');

        for (
            const namespace of
            Object.values(SOCKET_NAMESPACES)
        ) {

            assert.equal(
                io.of(namespace).name,
                namespace
            );

            console.log(
                `[OK] Namespace ${namespace}`
            );

            await expectConnectionRejected(
                url,
                namespace,
                undefined
            );

            console.log(
                `[OK] Missing token rejected: ${namespace}`
            );
        }

        await expectConnectionRejected(

            url,

            SOCKET_NAMESPACES.CHAT,

            'invalid-access-token'
        );

        console.log(
            '[OK] Invalid access token rejected'
        );

        const fakeToken = app.jwt.sign({

            sub: String(generateObjectId()),

            sid: String(generateObjectId()),

            role: 'CUSTOMER',

            type: 'access'
        });

        await expectConnectionRejected(

            url,

            SOCKET_NAMESPACES.CHAT,

            fakeToken
        );

        console.log(
            '[OK] Nonexistent session rejected'
        );

        console.log(
            '\nSOCKET FOUNDATION CHECK SUCCESSFUL'
        );

    } finally {

        try {

            await shutdownSocketServer();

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
}

main().catch(error => {

    console.error(
        'Socket check failed:',
        error
    );

    process.exitCode = 1;
});
