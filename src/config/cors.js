const env = require('./env');

const allowedOrigins = env.CORS_ORIGINS
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

const corsConfig = {
    origin(origin, callback) {
        // Mobile app, Postman, server-to-server
        if (!origin) {
            return callback(null, true);
        }

        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(null, false);
    },

    credentials: true,

    methods: [
        'GET',
        'POST',
        'PUT',
        'PATCH',
        'DELETE',
        'OPTIONS'
    ],

    allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Request-Id',
        'X-Device-Id',
        'Idempotency-Key'
    ],

    exposedHeaders: [
        'X-Request-Id',
        'Retry-After'
    ],

    maxAge: 86400
};

module.exports = corsConfig;
