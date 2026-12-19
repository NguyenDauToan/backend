
'use strict';

const {
    Worker,
    UnrecoverableError
} = require('bullmq');

const config = require('../config');

const {
    QUEUE_NAMES,
    JOB_NAMES
} = require('../constants');

const {
    isValidObjectId
} = require('../utils/objectId');

const {
    createLogger
} = require('../utils/logger');

const {
    createWorkerConnection,
    closeQueueConnection
} = require('../queues/connection');

const orderService = require(
    '../services/order'
);

const logger = createLogger(
    'order-worker'
);

// ==========================================
// PROCESS ORDER JOB
// ==========================================

async function processOrderJob(job) {

    if (
        job.name !==
        JOB_NAMES.CANCEL_EXPIRED_ORDER
    ) {
        throw new UnrecoverableError(
            `Unsupported order job: ${job.name}`
        );
    }

    const {
        orderId,
        expiresAt
    } = job.data || {};

    if (
        !isValidObjectId(orderId) ||

        !Number.isSafeInteger(expiresAt) ||

        expiresAt <= 0
    ) {
        throw new UnrecoverableError(
            'Invalid order expiration job'
        );
    }

    if (Date.now() < expiresAt) {
        throw new Error(
            'Order expiration job executed too early'
        );
    }

    const result =
        await orderService.expirePendingOrder(
            orderId,
            expiresAt
        );

    logger.info(
        {
            orderId,

            expired: result.expired,

            reason: result.reason
        },
        'Order expiration processed'
    );

    return {
        orderId,

        expired: result.expired,

        reason: result.reason || null
    };
}

// ==========================================
// CREATE ORDER WORKER
// ==========================================

async function createOrderWorker() {

    const connection =
        createWorkerConnection(
            QUEUE_NAMES.ORDER
        );

    let worker;

    try {

        worker = new Worker(
            QUEUE_NAMES.ORDER,

            processOrderJob,

            {
                connection,

                prefix: config.queue.prefix,

                concurrency: 2,

                lockDuration: 60000,

                stalledInterval: 30000,

                maxStalledCount: 1
            }
        );

        worker.on('completed', job => {
            logger.debug(
                { jobId: job.id },
                'Order job completed'
            );
        });

        worker.on('failed', (job, error) => {
            logger.error(
                {
                    err: error,

                    jobId: job?.id,

                    attemptsMade:
                        job?.attemptsMade
                },
                'Order job failed'
            );
        });

        worker.on('error', error => {
            logger.error(
                { err: error },
                'Order worker error'
            );
        });

        await worker.waitUntilReady();

        logger.info(
            'Order worker initialized'
        );

        return {
            worker,

            connection
        };

    } catch (error) {

        try {
            if (worker) {
                await worker.close();
            }
        } finally {
            await closeQueueConnection(
                connection
            );
        }

        throw error;
    }
}

module.exports = {
    processOrderJob,

    createOrderWorker
};
