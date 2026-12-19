
'use strict';

const {
    Server
} = require('socket.io');

const config = require('../config');

const {
    SOCKET_NAMESPACES
} = require('../constants');

const registerRedisAdapter = require('./adapter');

const {
    createSocketAuth,
    bindSocketExpiration,
    bindSocketSessionCheck
} = require('./auth');

const {
    joinIdentityRooms
} = require('./rooms');

const {
    setSocketServer,
    getSocketServer,
    clearSocketServer
} = require('./emitter');

const registerSocketHandlers = require('./handlers');



async function initializeSocketServer(app) {

    if (getSocketServer()) {
        throw new Error(
            'Socket.IO is already initialized'
        );
    }

    if (typeof app.jwt?.verify !== 'function') {
        throw new Error(
            'JWT plugin must be initialized before Socket.IO'
        );
    }

    const io = new Server(app.server, {

        ...config.socket.options,

        // WebSocket only for the current deployment.
        transports: ['websocket'],

        allowRequest: (request, callback) => {

            const origin = request.headers.origin;

            try {

                config.cors.origin(
                    origin,
                    (error, allowed) => {

                        callback(
                            null,
                            !error && allowed === true
                        );
                    }
                );

            } catch {

                callback(null, false);
            }
        }
    });

    try {

        registerRedisAdapter(io);

        const socketAuth = createSocketAuth(app);

        const namespaces = Object.values(
            SOCKET_NAMESPACES
        );

        // Disable unauthenticated root namespace.
        io.of('/').use((socket, next) => {

            next(
                new Error(
                    'Root namespace is disabled'
                )
            );
        });

        for (const namespace of namespaces) {

            const nsp = io.of(namespace);

            nsp.use(socketAuth);

            nsp.on('connection', socket => {

                Promise.resolve()
                    .then(async () => {

                        await joinIdentityRooms(socket);

                        if (!socket.connected) {
                            return;
                        }

                        bindSocketExpiration(socket);
                        bindSocketSessionCheck(app, socket);

                        registerSocketHandlers(
                            app,
                            socket,
                            namespace
                        );

                        app.log.debug({

                            socketId: socket.id,

                            userId: socket.data.user.id,

                            role: socket.data.user.role,

                            namespace

                        }, 'Socket connected');

                        socket.once(
                            'disconnect',
                            reason => {

                                app.log.debug({

                                    socketId: socket.id,

                                    namespace,

                                    reason

                                }, 'Socket disconnected');
                            }
                        );

                        socket.on('error', error => {

                            app.log.warn({

                                err: error,

                                socketId: socket.id

                            }, 'Socket error');
                        });

                        socket.emit('socket:ready', {

                            namespace,

                            userId: socket.data.user.id,

                            connectedAt:
                                new Date().toISOString()
                        });
                    })
                    .catch(error => {

                        app.log.error({

                            err: error,

                            socketId: socket.id

                        }, 'Socket initialization failed');

                        socket.disconnect();
                    });
            });
        }

        setSocketServer(io);

        app.log.info({

            namespaces,

            path: config.socket.options.path,

            adapter: 'redis'

        }, 'Socket.IO initialized');

        return io;

    } catch (error) {

        await io.close();

        clearSocketServer();

        throw error;
    }
}

async function shutdownSocketServer() {

    const io = getSocketServer();

    if (!io) {
        return;
    }

    try {

        // Disconnect local sockets only.
        // Do not disconnect users on other instances.
        for (
            const namespace of
            Object.values(SOCKET_NAMESPACES)
        ) {

            io.of(namespace)
                .local
                .disconnectSockets(true);
        }

        await io.close();

    } finally {

        clearSocketServer();
    }
}

module.exports = {
    initializeSocketServer,
    shutdownSocketServer
};
