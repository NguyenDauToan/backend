
'use strict';

const assert = require('node:assert/strict');

const {
    randomUUID
} = require('node:crypto');

const {
    Queue,
    Worker,
    QueueEvents
} = require('bullmq');

const config = require('../config');

const {
    createProducerConnection,
    createWorkerConnection,
    closeQueueConnection
} = require('../queues/connection');

const {
    processNotificationJob
} = require('../workers/notification');

const {
    processOrderJob
} = require('../workers/order');

async function main() {

    const queueName =
        `worker-check-${randomUUID()}`;

    let producerConnection;

    let workerConnection;

    let eventsConnection;

    let queue;

    let worker;

    let queueEvents;

    try {

        console.log(
            '\nINITIALIZING WORKER CHECK...\n'
        );

        assert.equal(
            typeof processNotificationJob,
            'function'
        );

        assert.equal(
            typeof processOrderJob,
            'function'
        );

        console.log(
            '[OK] Worker processors loaded'
        );

        producerConnection =
            createProducerConnection();

        workerConnection =
            createWorkerConnection('check');

        eventsConnection =
            createWorkerConnection('check-events');

        queue = new Queue(
            queueName,
            {
                connection:
                    producerConnection,

                prefix: config.queue.prefix
            }
        );

        queueEvents = new QueueEvents(
            queueName,
            {
                connection:
                    eventsConnection,

                prefix: config.queue.prefix
            }
        );

        worker = new Worker(
            queueName,

            async job => {

                if (
                    job.name === 'retry-check' &&
                    job.attemptsMade === 0
                ) {
                    throw new Error(
                        'Simulated temporary failure'
                    );
                }

                return {
                    processed: true,

                    value: job.data.value
                };
            },

            {
                connection:
                    workerConnection,

                prefix: config.queue.prefix,

                concurrency: 1
            }
        );

        worker.on('error', error => {
            console.error(
                'Worker error:',
                error.message
            );
        });

        queue.on('error', error => {
            console.error(
                'Queue error:',
                error.message
            );
        });

        queueEvents.on('error', error => {
            console.error(
                'Queue events error:',
                error.message
            );
        });

        await Promise.all([
            queue.waitUntilReady(),

            queueEvents.waitUntilReady(),

            worker.waitUntilReady()
        ]);

        console.log(
            '[OK] Worker connection'
        );

        // ==================================
        // NORMAL JOB
        // ==================================

        const job = await queue.add(
            'worker-check',

            { value: 100 }
        );

        const result =
            await job.waitUntilFinished(
                queueEvents,

                10000
            );

        assert.equal(
            result.processed,
            true
        );

        assert.equal(
            result.value,
            100
        );

        console.log(
            '[OK] Job processing'
        );

        // ==================================
        // RETRY JOB
        // ==================================

        const retryJob = await queue.add(
            'retry-check',

            { value: 200 },

            {
                attempts: 2,

                backoff: {
                    type: 'fixed',

                    delay: 500
                }
            }
        );

        const retryResult =
            await retryJob.waitUntilFinished(
                queueEvents,

                10000
            );

        assert.equal(
            retryResult.processed,
            true
        );

        assert.equal(
            retryResult.value,
            200
        );

        const completedJob =
            await queue.getJob(
                retryJob.id
            );

        assert.equal(
            completedJob.attemptsMade,
            2
        );

        console.log(
            '[OK] Automatic retry'
        );

        console.log(
            '\nWORKER CHECK SUCCESSFUL\n'
        );

    } finally {

        try {

            if (worker) {
                await worker.close();
            }

            if (queueEvents) {
                await queueEvents.close();
            }

            if (queue) {

                // Only remove the isolated test queue.
                await queue.obliterate({
                    force: true
                });

                await queue.close();
            }

        } finally {

            await Promise.allSettled([

                closeQueueConnection(
                    producerConnection
                ),

                closeQueueConnection(
                    workerConnection
                ),

                closeQueueConnection(
                    eventsConnection
                )
            ]);
        }
    }
}

main().catch(error => {

    console.error(
        '\nWORKER CHECK FAILED'
    );

    console.error(error);

    process.exitCode = 1;
});
