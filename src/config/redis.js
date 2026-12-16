const env = require('./env');

const redisConfig = {
    url: env.REDIS_URL,

    keyPrefix: env.REDIS_KEY_PREFIX,

    options: {
        connectTimeout: 5000,

        commandTimeout: 3000,

        maxRetriesPerRequest: 2,

        enableReadyCheck: true,

        enableOfflineQueue: false,

        lazyConnect: true,

        keepAlive: 10000,

        retryStrategy(times) {
            return Math.min(times * 200, 3000);
        }
    },

    ttl: {
        default: env.REDIS_CACHE_TTL,

        product: 300,

        productList: 120,

        category: 1800,

        store: 600,

        userProfile: 300,

        dashboard: 60,

        search: 60,

        settings: 600
    },

    keys: {
        product: 'product:',

        productList: 'products:list:',

        category: 'category:',

        user: 'user:',

        cart: 'cart:',

        order: 'order:',

        dashboard: 'dashboard:',

        search: 'search:',

        settings: 'settings:'
    }
};

module.exports = redisConfig;
