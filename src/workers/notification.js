
'use strict';

const {
    Worker,
    UnrecoverableError
} = require('bullmq');

const config = require('../config');

const {
    Notification,
    User
} = require('../models');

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

const notificationService = require(
    '../services/notification'
);

const logger = createLogger(
    'notification-worker'
);

// ==========================================
// PROCESS NOTIFICATION JOB
// ==========================================

async function processNotificationJob(job) {

    if (
        job.name !==
        JOB_NAMES.SEND_PUSH_NOTIFICATION
    ) {
        throw new UnrecoverableError(
            `Unsupported notification job: ${job.name}`
        );
    }

    const {
        userId,
        notificationId
    } = job.data || {};

    if (
        !isValidObjectId(userId) ||
        !isValidObjectId(notificationId)
    ) {
        throw new UnrecoverableError(
            'Invalid notification job data'
        );
    }

    if (!config.firebase.enabled) {
        return {
            skipped: true,
            reason: 'FIREBASE_DISABLED'
        };
    }

    const [notification, user] =
        await Promise.all([

            Notification.findOne({
                _id: notificationId,
                userId
            })
                .lean()
                .exec(),

            User.findOne({
                _id: userId,
                status: 'ACTIVE',
                deletedAt: null
            })
                .select('_id')
                .lean()
                .exec()
        ]);

    if (!notification || !user) {
        return {
            skipped: true,
            reason: 'NOTIFICATION_OR_USER_NOT_FOUND'
        };
    }

    const result =
        await notificationService.sendPushNotification(
            userId,
            {
                title: notification.title,

                content: notification.content,

                type: notification.type,

                referenceId:
                    notification.referenceId,

                notificationId:
                    String(notification._id),

                image: notification.image,

                deepLink: notification.deepLink
            }
        );

    return {
        notificationId:
            String(notification._id),

        result: result ?? null
    };
}

// ==========================================
// CREATE WORKER
// ==========================================

async function createNotificationWorker() {

    const connection =
        createWorkerConnection(
            QUEUE_NAMES.NOTIFICATION
        );

    let worker;

    try {
        worker = new Worker(
            QUEUE_NAMES.NOTIFICATION,

            processNotificationJob,

            {
                connection,

                prefix: config.queue.prefix,

                concurrency: 5,

                lockDuration: 30000,

                stalledInterval: 30000,

                maxStalledCount: 1
            }
        );

        worker.on('completed', job => {
            logger.debug(
                { jobId: job.id },
                'Notification job completed'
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
                'Notification job failed'
            );
        });

        worker.on('error', error => {
            logger.error(
                { err: error },
                'Notification worker error'
            );
        });

        await worker.waitUntilReady();

        logger.info(
            'Notification worker initialized'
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
    processNotificationJob,

    createNotificationWorker
};
