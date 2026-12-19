
'use strict';

const {
    createNotificationWorker
} = require('./notification');

const {
    createOrderWorker
} = require('./order');

const {
    closeQueueConnection
} = require('../queues/connection');

const {
    createLogger
} = require('../utils/logger');

const logger = createLogger(
    'worker-manager'
);

const workers = new Map();

let initialized = false;

let initializationPromise = null;

// ==========================================
// INITIALIZE WORKERS
// ==========================================

async function initializeWorkers() {

    if (initialized) {
        return;
    }

    if (initializationPromise) {
        return initializationPromise;
    }

    initializationPromise = (async () => {

        try {

            const notificationWorker =
                await createNotificationWorker();

            workers.set(
                'notification',
                notificationWorker
            );

            const orderWorker =
                await createOrderWorker();

            workers.set(
                'order',
                orderWorker
            );

            initialized = true;

            logger.info(
                {
                    workers: workers.size
                },
                'All workers initialized'
            );

        } catch (error) {

            await shutdownWorkers();

            throw error;
        }
    })();

    try {

        await initializationPromise;

    } finally {

        initializationPromise = null;
    }
}

// ==========================================
// GET WORKER
// ==========================================

function getWorker(name) {

    const instance = workers.get(name);

    if (!instance) {
        throw new Error(
            `Worker not available: ${name}`
        );
    }

    return instance.worker;
}

// ==========================================
// WORKER HEALTH
// ==========================================

function getWorkerStatus() {

    return Array.from(
        workers.entries(),

        ([name, instance]) => ({
            name,

            running:
                instance.worker.isRunning(),

            paused:
                instance.worker.isPaused(),

            redisStatus:
                instance.connection.status
        })
    );
}

// ==========================================
// INITIALIZATION STATUS
// ==========================================

function isWorkersInitialized() {

    return initialized;
}

// ==========================================
// SHUTDOWN WORKERS
// ==========================================

async function shutdownWorkers() {

    initialized = false;

    const results =
        await Promise.allSettled(

            Array.from(
                workers.values(),

                async instance => {

                    try {

                        await instance.worker.close();

                    } finally {

                        await closeQueueConnection(
                            instance.connection
                        );
                    }
                }
            )
        );

    for (const result of results) {

        if (result.status === 'rejected') {

            logger.warn(
                { err: result.reason },
                'Worker shutdown failed'
            );
        }
    }

    workers.clear();

    logger.info(
        'All workers closed'
    );
}

module.exports = {
    initializeWorkers,

    shutdownWorkers,

    getWorker,

    getWorkerStatus,

    isWorkersInitialized
};
