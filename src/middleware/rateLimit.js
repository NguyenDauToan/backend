'use strict';

const fastifyRateLimit = require('@fastify/rate-limit');

const env = require('../config/env');

const {
    getRateLimitClient
} = require('../database/redis/clients');

const {
    ERROR_CODES,
    getErrorMessage
} = require('../constants');

const RATE_LIMITS = Object.freeze({
    GLOBAL: Object.freeze({
        max: env.RATE_LIMIT_MAX,
        timeWindow: env.RATE_LIMIT_WINDOW_MS
    }),

    AUTH: Object.freeze({
        max: env.AUTH_RATE_LIMIT_MAX,
        timeWindow: 60000
    }),

    REGISTER: Object.freeze({
        max: 5,
        timeWindow: 3600000
    }),

    SEARCH: Object.freeze({
        max: 60,
        timeWindow: 60000
    }),

    CHECKOUT: Object.freeze({
        max: 10,
        timeWindow: 60000
    }),

    UPLOAD: Object.freeze({
        max: 20,
        timeWindow: 60000
    })
});

function buildRateLimitResponse(request) {
    const error = new Error(
        getErrorMessage(
            ERROR_CODES.RATE_LIMIT_EXCEEDED
        )
    );

    error.statusCode = 429;
    error.code = ERROR_CODES.RATE_LIMIT_EXCEEDED;

    return error;
}

async function registerRateLimit(app) {
    const redis = getRateLimitClient();

    if (!redis || redis.status !== 'ready') {
        throw new Error(
            'Rate limit Redis client is not ready'
        );
    }

    await app.register(fastifyRateLimit, {
        global: true,

        max: RATE_LIMITS.GLOBAL.max,

        timeWindow: RATE_LIMITS.GLOBAL.timeWindow,

        hook: 'onRequest',

        redis,

        nameSpace: 'sales:rate-limit:',

        skipOnError: false,

        keyGenerator: request => request.ip,

        errorResponseBuilder: buildRateLimitResponse
    });
}

const authRateLimit = RATE_LIMITS.AUTH;

const registerAccountRateLimit = RATE_LIMITS.REGISTER;

const searchRateLimit = RATE_LIMITS.SEARCH;

const checkoutRateLimit = RATE_LIMITS.CHECKOUT;

const uploadRateLimit = RATE_LIMITS.UPLOAD;

module.exports = {
    RATE_LIMITS,
    registerRateLimit,
    authRateLimit,
    registerAccountRateLimit,
    searchRateLimit,
    checkoutRateLimit,
    uploadRateLimit
};