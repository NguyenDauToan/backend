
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
    addJob,
    removeJob
} = require('./producer');

const DEFAULT_TIMEOUT_MINUTES = 30;

function getExpirationJobId(orderId) {

    if (!isValidObjectId(orderId)) {
        throw new TypeError(
            'Invalid order ID'
        );
    }

    return `expire-order-${String(orderId)}`;
}

// ==========================================
// SCHEDULE ORDER EXPIRATION
// ==========================================

async function scheduleOrderExpiration(
    orderId,
    expiresAt
) {

    const timestamp =
        expiresAt instanceof Date
            ? expiresAt.getTime()
            : expiresAt;

    if (
        !Number.isSafeInteger(timestamp) ||
        timestamp <= 0
    ) {
        throw new TypeError(
            'Invalid order expiration time'
        );
    }

    const jobId =
        getExpirationJobId(orderId);

    const delay = Math.max(
        0,
        timestamp - Date.now()
    );

    return addJob(
        QUEUE_NAMES.ORDER,

        JOB_NAMES.CANCEL_EXPIRED_ORDER,

        {
            orderId: String(orderId),

            expiresAt: timestamp
        },

        {
            jobId,

            delay,

            priority: QUEUE_PRIORITY.HIGH
        }
    );
}

// ==========================================
// CANCEL EXPIRATION JOB
// ==========================================

async function cancelOrderExpiration(
    orderId
) {
    return removeJob(
        QUEUE_NAMES.ORDER,

        getExpirationJobId(orderId)
    );
}

module.exports = {
    DEFAULT_TIMEOUT_MINUTES,

    getExpirationJobId,

    scheduleOrderExpiration,

    cancelOrderExpiration
};
