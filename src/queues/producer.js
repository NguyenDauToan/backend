'use strict';

const { Queue } = require('bullmq');

const config = require('../config');

const {
    QUEUE_NAMES
} = require('../constants');

const {
    createLogger
} = require('../utils/logger');

const {
    createProducerConnection,
    closeQueueConnection
} = require('./connection');

const logger = createLogger('queue-producer');

const ACTIVE_QUEUES = Object.freeze([
    QUEUE_NAMES.NOTIFICATION,

    QUEUE_NAMES.ORDER
]);

const queues = new Map();

let connection = null;

let initialized = false;

let initializationPromise = null;

// ==========================================
// INITIALIZE QUEUES
// ==========================================

async function initializeQueues() {
    if (initialized) {
        return;
    }

    if (initializationPromise) {
        return initializationPromise;
    }

    initializationPromise = (async () => {
        try {
            connection =
                createProducerConnection();

            for (const queueName of ACTIVE_QUEUES) {
                const queue = new Queue(
                    queueName,
                    {
                        connection,

                        prefix:
                            config.queue.prefix,

                        defaultJobOptions:
                            config.queue.defaultJobOptions
                    }
                );

                queues.set(
                    queueName,
                    queue
                );

                queue.on('error', error => {
                    logger.error(
                        {
                            err: error,
                            queue: queueName
                        },
                        'Queue error'
                    );
                });

                await queue.waitUntilReady();

                logger.info(
                    { queue: queueName },
                    'Queue initialized'
                );
            }

            initialized = true;

        } catch (error) {
            await shutdownQueues();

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
// GET QUEUE
// ==========================================

function getQueue(queueName) {
    if (!initialized) {
        throw new Error(
            'Queues have not been initialized'
        );
    }

    const queue = queues.get(queueName);

    if (!queue) {
        throw new Error(
            `Queue not available: ${queueName}`
        );
    }

    return queue;
}

// ==========================================
// ADD JOB
// ==========================================

async function addJob(
    queueName,
    jobName,
    data,
    options = {}
) {
    const queue = getQueue(queueName);

    const job = await queue.add(
        jobName,
        data,
        options
    );

    logger.debug(
        {
            queue: queueName,

            jobName,

            jobId: job.id
        },
        'Job added'
    );

    return {
        id: job.id,

        name: job.name,

        queue: queueName
    };
}

// ==========================================
// REMOVE JOB
// ==========================================

async function removeJob(
    queueName,
    jobId
) {
    const queue = getQueue(queueName);

    const job = await queue.getJob(jobId);

    if (!job) {
        return false;
    }

    if (await job.isActive()) {
        return false;
    }

    await job.remove();

    return true;
}

// ==========================================
// QUEUE STATISTICS
// ==========================================

async function getQueueStatistics(
    queueName
) {
    const queue = getQueue(queueName);

    const counts = await queue.getJobCounts(
        'waiting',

        'active',

        'completed',

        'failed',

        'delayed',

        'paused'
    );

    return {
        name: queueName,

        ...counts
    };
}

// ==========================================
// ALL QUEUE STATISTICS
// ==========================================

async function getAllQueueStatistics() {
    return Promise.all(
        ACTIVE_QUEUES.map(
            getQueueStatistics
        )
    );
}

// ==========================================
// CHECK QUEUE STATUS
// ==========================================

function isQueueInitialized() {
    return initialized;
}

// ==========================================
// SHUTDOWN
// ==========================================

async function shutdownQueues() {
    initialized = false;

    const results = await Promise.allSettled(
        Array.from(
            queues.values(),
            queue => queue.close()
        )
    );

    for (const result of results) {
        if (result.status === 'rejected') {
            logger.warn(
                { err: result.reason },
                'Queue shutdown failed'
            );
        }
    }

    queues.clear();

    await closeQueueConnection(
        connection
    );

    connection = null;

    logger.info('Queues closed');
}

module.exports = {
    ACTIVE_QUEUES,

    initializeQueues,

    getQueue,

    addJob,

    removeJob,

    getQueueStatistics,

    getAllQueueStatistics,

    isQueueInitialized,

    shutdownQueues
};