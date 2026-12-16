const env = require('./env');

const queueConfig = {
    prefix: env.QUEUE_PREFIX,

    redisUrl: env.REDIS_URL,

    queues: {
        email: 'email',

        notification: 'notification',

        order: 'order',

        payment: 'payment',

        inventory: 'inventory',

        image: 'image',

        analytics: 'analytics'
    },

    connectionOptions: {
        producer: {
            maxRetriesPerRequest: 1,

            enableReadyCheck: true,

            enableOfflineQueue: false
        },

        worker: {
            maxRetriesPerRequest: null,

            enableReadyCheck: true
        }
    },

    defaultJobOptions: {
        attempts: env.QUEUE_ATTEMPTS,

        backoff: {
            type: 'exponential',

            delay: env.QUEUE_BACKOFF_MS
        },

        removeOnComplete: {
            age: 86400,

            count: 1000
        },

        removeOnFail: {
            age: 604800,

            count: 5000
        }
    },

    worker: {
        concurrency: env.WORKER_CONCURRENCY,

        lockDuration: 30000,

        stalledInterval: 30000,

        maxStalledCount: 1
    }
};

module.exports = queueConfig;
