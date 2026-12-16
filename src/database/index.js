const pino = require('pino');

const loggerConfig = require('../config/logger');

const mongodb = require('./mongodb/connection');
const mongodbIndexes = require('./mongodb/indexes');
const mongodbHealth = require('./mongodb/health');

const redis = require('./redis/connection');
const redisClients = require('./redis/clients');
const redisHealth = require('./redis/health');

const logger = pino(loggerConfig).child({
    module: 'database'
});

let initialized = false;
let initializationPromise = null;
let shutdownPromise = null;

async function initializeDatabase() {
    if (shutdownPromise) {
        await shutdownPromise;
    }

    if (initialized) {
        const health = await checkDatabaseHealth();

        if (health.status === 'UP') {
            return;
        }

        throw new Error(
            'Database initialized but not ready'
        );
    }

    if (initializationPromise) {
        return initializationPromise;
    }

    initializationPromise = (async () => {
        const startTime = Date.now();

        try {
            logger.info('Initializing databases');

            // Register all MongoDB models
            mongodbIndexes.loadModels();

            // Initialize MongoDB and Redis in parallel
            const results = await Promise.allSettled([
                mongodb.connectMongoDB(),
                redisClients.initializeRedisClients()
            ]);

            const failed = results.find(
                result => result.status === 'rejected'
            );

            if (failed) {
                throw failed.reason;
            }

            initialized = true;

            logger.info({
                durationMs: Date.now() - startTime
            }, 'All databases initialized');
        } catch (error) {
            initialized = false;

            await Promise.allSettled([
                mongodb.disconnectMongoDB(),
                redis.disconnectAllRedisClients()
            ]);

            logger.error({
                error: error.message
            }, 'Database initialization failed');

            throw error;
        }
    })();

    try {
        await initializationPromise;
    } finally {
        initializationPromise = null;
    }
}

async function checkDatabaseHealth() {
    const startTime = Date.now();

    const [mongoResult, redisResult] = await Promise.all([
        mongodbHealth.checkMongoHealth(),
        redisHealth.checkRedisHealth()
    ]);

    let status = 'UP';

    if (
        mongoResult.status === 'DOWN' ||
        redisResult.status === 'DOWN'
    ) {
        status = 'DOWN';
    } else if (
        mongoResult.status === 'DEGRADED' ||
        redisResult.status === 'DEGRADED'
    ) {
        status = 'DEGRADED';
    }

    return {
        status,
        initialized,
        durationMs: Date.now() - startTime,
        timestamp: new Date().toISOString(),
        services: {
            mongodb: mongoResult,
            redis: redisResult
        }
    };
}

async function shutdownDatabase() {
    if (shutdownPromise) {
        return shutdownPromise;
    }

    shutdownPromise = (async () => {
        if (initializationPromise) {
            await initializationPromise.catch(() => {});
        }

        logger.info('Shutting down databases');

        initialized = false;

        const results = await Promise.allSettled([
            redis.disconnectAllRedisClients(),
            mongodb.disconnectMongoDB()
        ]);

        const failed = results.filter(
            result => result.status === 'rejected'
        );

        if (failed.length > 0) {
            logger.error({
                errors: failed.map(
                    item => item.reason?.message
                )
            }, 'Database shutdown completed with errors');

            throw new Error(
                'One or more databases failed to close'
            );
        }

        logger.info('Database shutdown completed');
    })();

    try {
        await shutdownPromise;
    } finally {
        shutdownPromise = null;
    }
}

function isDatabaseInitialized() {
    return initialized;
}

module.exports = {
    initializeDatabase,
    shutdownDatabase,
    checkDatabaseHealth,
    isDatabaseInitialized,

    mongodb,
    mongodbIndexes,
    mongodbHealth,

    redis,
    redisClients,
    redisHealth
};