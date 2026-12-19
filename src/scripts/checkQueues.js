
'use strict';

const assert = require('node:assert/strict');

const { randomUUID } = require('node:crypto');

const {
    QUEUE_NAMES
} = require('../constants');

const {
    initializeQueues,
    shutdownQueues,
    getQueue,
    addJob,
    removeJob,
    getAllQueueStatistics,
    isQueueInitialized
} = require('../queues');

async function main() {
    const jobId = `queue-check-${randomUUID()}`;

    let jobCreated = false;

    try {
        console.log('\nINITIALIZING QUEUES...\n');

        await initializeQueues();

        assert.equal(isQueueInitialized(), true);

        console.log('[OK] Queue initialization');

        const queue = getQueue(
            QUEUE_NAMES.NOTIFICATION
        );

        await queue.waitUntilReady();

        console.log('[OK] Redis connection');

        const firstJob = await addJob(
            QUEUE_NAMES.NOTIFICATION,
            'queue-check',
            {
                test: true
            },
            {
                jobId,
                delay: 3600000,
                attempts: 1
            }
        );

        jobCreated = true;

        assert.equal(firstJob.id, jobId);

        console.log('[OK] Add delayed job');

        const secondJob = await addJob(
            QUEUE_NAMES.NOTIFICATION,
            'queue-check',
            {
                test: false
            },
            {
                jobId,
                delay: 3600000
            }
        );

        assert.equal(firstJob.id, secondJob.id);

        const storedJob = await queue.getJob(jobId);

        assert.ok(storedJob);

        assert.equal(storedJob.data.test, true);

        assert.equal(
            await storedJob.getState(),
            'delayed'
        );

        console.log('[OK] Duplicate job protection');

        const removed = await removeJob(
            QUEUE_NAMES.NOTIFICATION,
            jobId
        );

        assert.equal(removed, true);

        assert.equal(
            await queue.getJob(jobId),
            undefined
        );

        jobCreated = false;

        console.log('[OK] Remove job');

        const statistics =
            await getAllQueueStatistics();

        console.table(statistics);

        console.log('\nQUEUE CHECK SUCCESSFUL\n');

    } finally {
        try {
            if (
                jobCreated &&
                isQueueInitialized()
            ) {
                await removeJob(
                    QUEUE_NAMES.NOTIFICATION,
                    jobId
                );
            }
        } finally {
            await shutdownQueues();
        }
    }
}

main().catch(error => {
    console.error('\nQUEUE CHECK FAILED');

    console.error(error);

    process.exitCode = 1;
});
