const env = require('./env');

const allowedOrigins = env.CORS_ORIGINS
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

const socketConfig = {
    options: {
        path: env.SOCKET_PATH,

        cors: {
            origin: allowedOrigins,

            methods: ['GET', 'POST'],

            credentials: true
        },

        transports: [
            'websocket',
            'polling'
        ],

        pingInterval: env.SOCKET_PING_INTERVAL,

        pingTimeout: env.SOCKET_PING_TIMEOUT,

        connectTimeout: 10000,

        maxHttpBufferSize: 1048576,

        perMessageDeflate: false,

        allowEIO3: false
    },

    redisAdapter: {
        key: 'sales-socket.io',

        requestsTimeout: 5000
    },

    namespaces: {
        chat: '/chat',

        notification: '/notification',

        order: '/order',

        delivery: '/delivery'
    },

    rooms: {
        user: 'user:',

        conversation: 'conversation:',

        order: 'order:',

        store: 'store:'
    }
};

module.exports = socketConfig;
