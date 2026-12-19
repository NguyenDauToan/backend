const env = require('./env');

const appConfig = {
    name: env.APP_NAME,

    version: env.APP_VERSION,

    environment: env.NODE_ENV,

    host: env.HOST,

    port: env.PORT,

    apiPrefix: env.API_PREFIX,

    isDevelopment: env.NODE_ENV === 'development',

    isProduction: env.NODE_ENV === 'production',

    isTest: env.NODE_ENV === 'test',

    fastify: {
        trustProxy: env.TRUST_PROXY,

        requestTimeout: env.REQUEST_TIMEOUT,

        connectionTimeout: 10000,

        keepAliveTimeout: 72000,

        bodyLimit: env.BODY_LIMIT,

        routerOptions: {
            maxParamLength: 200
        },
    },

    pagination: {
        defaultPage: 1,

        defaultLimit: 20,

        maxLimit: 100
    },

    shutdownTimeout: 10000,

    timezone: 'Asia/Ho_Chi_Minh',

    currency: 'VND'
};

module.exports = appConfig;