'use strict';

const Redis = require('ioredis');

const config = require('../config');

const {
    createLogger
} = require('../utils/logger');

const logger = createLogger('queue-connection');

// ==========================================
// REDIS CONNECTION
// ==========================================

function createQueueConnection(
    name,
    options = {}
) {
    const isWorker = options.isWorker === true;

    const connection = new Redis(
        config.redis.url,
        {
            connectionName: `sales-queue:${name}`,

            connectTimeout: 5000,

            keepAlive: 10000,

            enableReadyCheck: true,

            enableOfflineQueue: isWorker,

            maxRetriesPerRequest:
                isWorker ? null : 1,

            retryStrategy(times) {
                return Math.min(
                    times * 200,
                    3000
                );
            }
        }
    );

    connection.on('ready', () => {
        logger.info(
            { connection: name },
            'Queue Redis connection ready'
        );
    });

    connection.on('error', error => {
        logger.error(
            {
                err: error,
                connection: name
            },
            'Queue Redis connection error'
        );
    });

    connection.on('reconnecting', () => {
        logger.warn(
            { connection: name },
            'Queue Redis reconnecting'
        );
    });

    return connection;
}

// ==========================================
// PRODUCER CONNECTION
// ==========================================

function createProducerConnection() {
    return createQueueConnection(
        'producer'
    );
}

// ==========================================
// WORKER CONNECTION
// ==========================================

function createWorkerConnection(name) {
    return createQueueConnection(
        `worker:${name}`,
        {
            isWorker: true
        }
    );
}

// ==========================================
// CLOSE CONNECTION
// ==========================================

async function closeQueueConnection(
    connection
) {
    if (!connection) {
        return;
    }

    try {
        if (connection.status === 'ready') {
            await connection.quit();
        }
    } catch (error) {
        logger.warn(
            { err: error },
            'Queue Redis graceful shutdown failed'
        );
    } finally {
        connection.disconnect();
    }
}

module.exports = {
    createQueueConnection,

    createProducerConnection,

    createWorkerConnection,

    closeQueueConnection
};