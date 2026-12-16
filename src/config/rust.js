const env = require('./env');

const rustConfig = {
    enabled: env.RUST_ENABLED,

    baseURL: env.RUST_SERVICE_URL
        .replace(/\/+$/, ''),

    timeout: env.RUST_TIMEOUT,

    headers: {
        'Content-Type': 'application/json',

        Authorization:
            `Bearer ${env.RUST_SERVICE_TOKEN}`
    },

    endpoints: {
        health: '/health',

        calculateDistance:
            '/api/v1/geo/distance',

        nearestStores:
            '/api/v1/geo/nearest-stores',

        calculateShippingFee:
            '/api/v1/pricing/shipping',

        calculateDiscount:
            '/api/v1/pricing/discount',

        analytics:
            '/api/v1/analytics/summary',

        recommendations:
            '/api/v1/recommendations'
    },

    retry: {
        maxAttempts: 2,

        delayMs: 200
    },

    circuitBreaker: {
        failureThreshold: 5,

        resetTimeout: 30000
    }
};

module.exports = rustConfig;
