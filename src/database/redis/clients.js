const redisConfig = require('../../config/redis');
const queueConfig = require('../../config/queue');

const {
    createRedisClient,
    connectRedisClient,
    getRedisClient
} = require('./connection');

const REDIS_CLIENTS = Object.freeze({
    CACHE: 'cache',
    RATE_LIMIT: 'rate-limit',
    QUEUE: 'queue',
    SOCKET_PUB: 'socket-pub',
    SOCKET_SUB: 'socket-sub'
});

async function initializeRedisClients() {
    // Cache
    createRedisClient(REDIS_CLIENTS.CACHE, {
        keyPrefix: redisConfig.keyPrefix,
        maxRetriesPerRequest: 2,
        enableOfflineQueue: false
    });

    // Rate Limit
    createRedisClient(REDIS_CLIENTS.RATE_LIMIT, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false
    });

    // BullMQ Producer
    createRedisClient(REDIS_CLIENTS.QUEUE, {
        ...queueConfig.connectionOptions.producer,
        commandTimeout: undefined
    });

    // Socket.IO Publisher
    createRedisClient(REDIS_CLIENTS.SOCKET_PUB, {
        maxRetriesPerRequest: 2,
        enableOfflineQueue: false
    });

    // Socket.IO Subscriber
    createRedisClient(REDIS_CLIENTS.SOCKET_SUB, {
        maxRetriesPerRequest: null,
        enableOfflineQueue: true,
        commandTimeout: undefined,
        autoResubscribe: true
    });

    await Promise.all(
        Object.values(REDIS_CLIENTS).map(name =>
            connectRedisClient(name)
        )
    );

    return {
        cache: getCacheClient(),
        rateLimit: getRateLimitClient(),
        queue: getQueueClient(),
        socketPub: getSocketPubClient(),
        socketSub: getSocketSubClient()
    };
}

function getCacheClient() {
    return getRedisClient(REDIS_CLIENTS.CACHE);
}

function getRateLimitClient() {
    return getRedisClient(REDIS_CLIENTS.RATE_LIMIT);
}

function getQueueClient() {
    return getRedisClient(REDIS_CLIENTS.QUEUE);
}

function getSocketPubClient() {
    return getRedisClient(REDIS_CLIENTS.SOCKET_PUB);
}

function getSocketSubClient() {
    return getRedisClient(REDIS_CLIENTS.SOCKET_SUB);
}

function createWorkerRedisClient(workerName) {
    if (
        typeof workerName !== 'string' ||
        !workerName.trim()
    ) {
        throw new Error('Worker name is required');
    }

    return createRedisClient(
        `worker-${workerName}`,
        {
            ...queueConfig.connectionOptions.worker,
            maxRetriesPerRequest: null,
            enableOfflineQueue: true,
            commandTimeout: undefined
        }
    );
}

module.exports = {
    REDIS_CLIENTS,
    initializeRedisClients,
    getCacheClient,
    getRateLimitClient,
    getQueueClient,
    getSocketPubClient,
    getSocketSubClient,
    createWorkerRedisClient
};