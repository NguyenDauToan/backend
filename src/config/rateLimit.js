const env = require('./env');

const rateLimitConfig = {
    global: {
        global: true,

        max: env.RATE_LIMIT_MAX,

        timeWindow: env.RATE_LIMIT_WINDOW_MS,

        keyGenerator(request) {
            return request.ip;
        },

        skipOnError: false
    },

    auth: {
        max: env.AUTH_RATE_LIMIT_MAX,

        timeWindow: 60000
    },

    register: {
        max: 5,

        timeWindow: 3600000
    },

    forgotPassword: {
        max: 5,

        timeWindow: 900000
    },

    search: {
        max: 60,

        timeWindow: 60000
    },

    checkout: {
        max: 10,

        timeWindow: 60000
    },

    upload: {
        max: 20,

        timeWindow: 60000
    }
};

module.exports = rateLimitConfig;
