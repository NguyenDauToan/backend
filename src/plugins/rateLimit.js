
'use strict';

const {
    registerRateLimit: registerRateLimitMiddleware
} = require('../middleware/rateLimit');

async function registerRateLimit(app) {

    if (
        typeof registerRateLimitMiddleware !== 'function'
    ) {
        throw new Error(
            'Rate limit middleware is invalid'
        );
    }

    await registerRateLimitMiddleware(app);

    app.log.info(
        'Redis rate limit plugin registered'
    );
}

module.exports = registerRateLimit;
