'use strict';

const { QUEUE_NAMES } = require('./queueNames');

const JOB_NAMES = Object.freeze({
    // Email
    SEND_EMAIL: 'send-email',
    SEND_VERIFICATION_EMAIL: 'send-verification-email',
    SEND_PASSWORD_RESET_EMAIL: 'send-password-reset-email',
    SEND_ORDER_EMAIL: 'send-order-email',

    // Notification
    SEND_NOTIFICATION: 'send-notification',
    SEND_PUSH_NOTIFICATION: 'send-push-notification',
    SEND_ORDER_NOTIFICATION: 'send-order-notification',
    SEND_BULK_NOTIFICATION: 'send-bulk-notification',

    // Order
    PROCESS_ORDER: 'process-order',
    CANCEL_EXPIRED_ORDER: 'cancel-expired-order',
    COMPLETE_DELIVERED_ORDER: 'complete-delivered-order',

    // Payment
    VERIFY_PAYMENT: 'verify-payment',
    RECONCILE_PAYMENT: 'reconcile-payment',
    PROCESS_REFUND: 'process-refund',

    // Inventory
    RELEASE_EXPIRED_STOCK: 'release-expired-stock',
    CHECK_LOW_STOCK: 'check-low-stock',

    // Image
    OPTIMIZE_IMAGE: 'optimize-image',
    GENERATE_THUMBNAIL: 'generate-thumbnail',
    DELETE_UNUSED_IMAGE: 'delete-unused-image',

    // Analytics
    GENERATE_DAILY_REPORT: 'generate-daily-report',
    GENERATE_MONTHLY_REPORT: 'generate-monthly-report',
    UPDATE_DASHBOARD: 'update-dashboard',
    AGGREGATE_PRODUCT_STATS: 'aggregate-product-stats'
});

const J = JOB_NAMES;
const Q = QUEUE_NAMES;

const JOB_QUEUE_MAP = Object.freeze({
    [J.SEND_EMAIL]: Q.EMAIL,
    [J.SEND_VERIFICATION_EMAIL]: Q.EMAIL,
    [J.SEND_PASSWORD_RESET_EMAIL]: Q.EMAIL,
    [J.SEND_ORDER_EMAIL]: Q.EMAIL,

    [J.SEND_NOTIFICATION]: Q.NOTIFICATION,
    [J.SEND_PUSH_NOTIFICATION]: Q.NOTIFICATION,
    [J.SEND_ORDER_NOTIFICATION]: Q.NOTIFICATION,
    [J.SEND_BULK_NOTIFICATION]: Q.NOTIFICATION,

    [J.PROCESS_ORDER]: Q.ORDER,
    [J.CANCEL_EXPIRED_ORDER]: Q.ORDER,
    [J.COMPLETE_DELIVERED_ORDER]: Q.ORDER,

    [J.VERIFY_PAYMENT]: Q.PAYMENT,
    [J.RECONCILE_PAYMENT]: Q.PAYMENT,
    [J.PROCESS_REFUND]: Q.PAYMENT,

    [J.RELEASE_EXPIRED_STOCK]: Q.INVENTORY,
    [J.CHECK_LOW_STOCK]: Q.INVENTORY,

    [J.OPTIMIZE_IMAGE]: Q.IMAGE,
    [J.GENERATE_THUMBNAIL]: Q.IMAGE,
    [J.DELETE_UNUSED_IMAGE]: Q.IMAGE,

    [J.GENERATE_DAILY_REPORT]: Q.ANALYTICS,
    [J.GENERATE_MONTHLY_REPORT]: Q.ANALYTICS,
    [J.UPDATE_DASHBOARD]: Q.ANALYTICS,
    [J.AGGREGATE_PRODUCT_STATS]: Q.ANALYTICS
});

function getQueueForJob(jobName) {
    if (!Object.hasOwn(JOB_QUEUE_MAP, jobName)) {
        throw new Error(`Unknown job: ${jobName}`);
    }

    return JOB_QUEUE_MAP[jobName];
}

module.exports = {
    JOB_NAMES,
    JOB_QUEUE_MAP,
    getQueueForJob
};