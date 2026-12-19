'use strict';

const {
    QUEUE_NAMES,
    JOB_NAMES,
    QUEUE_PRIORITY
} = require('../constants');

const {
    isValidObjectId
} = require('../utils/objectId');

const {
    addJob
} = require('./producer');

// ==========================================
// ENQUEUE PUSH NOTIFICATION
// ==========================================

async function enqueuePushNotification(
    userId,
    notificationId
) {
    if (!isValidObjectId(userId)) {
        throw new TypeError(
            'Invalid notification user ID'
        );
    }

    if (!isValidObjectId(notificationId)) {
        throw new TypeError(
            'Invalid notification ID'
        );
    }

    const jobId = [
        'push',
        String(notificationId)
    ].join('-');

    return addJob(
        QUEUE_NAMES.NOTIFICATION,

        JOB_NAMES.SEND_PUSH_NOTIFICATION,

        {
            userId: String(userId),

            notificationId:
                String(notificationId)
        },

        {
            jobId,

            priority:
                QUEUE_PRIORITY.NORMAL
        }
    );
}

module.exports = {
    enqueuePushNotification
};