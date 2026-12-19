
'use strict';

const assert = require('node:assert/strict');

const {
    Order
} = require('../models');

const orderService = require(
    '../services/order'
);

const notificationService = require(
    '../services/notification'
);

const orderQueue = require(
    '../queues/order'
);

const notificationQueue = require(
    '../queues/notification'
);

const {
    processOrderJob
} = require('../workers/order');

const {
    processNotificationJob
} = require('../workers/notification');

const {
    reconcileExpiredOrders,

    startOrderReconciliation,

    stopOrderReconciliation
} = require('../jobs/reconcileOrders');

async function main() {

    console.log(
        '\nCHECKING QUEUE INTEGRATION...\n'
    );

    assert.ok(
        Order.schema.path('expiresAt')
    );

    assert.equal(
        Order.schema.path('expiresAt').instance,
        'Date'
    );

    console.log(
        '[OK] Order expiration schema'
    );

    assert.equal(
        typeof orderService.createOrder,
        'function'
    );

    assert.equal(
        typeof orderService.expirePendingOrder,
        'function'
    );

    console.log(
        '[OK] Order service'
    );

    assert.equal(
        typeof notificationService.createNotification,
        'function'
    );

    assert.equal(
        typeof notificationService.sendPushNotification,
        'function'
    );

    console.log(
        '[OK] Notification service'
    );

    assert.equal(
        typeof orderQueue.scheduleOrderExpiration,
        'function'
    );

    assert.equal(
        typeof notificationQueue.enqueuePushNotification,
        'function'
    );

    console.log(
        '[OK] Queue producers'
    );

    assert.equal(
        typeof processOrderJob,
        'function'
    );

    assert.equal(
        typeof processNotificationJob,
        'function'
    );

    console.log(
        '[OK] Worker processors'
    );

    assert.equal(
        typeof reconcileExpiredOrders,
        'function'
    );

    assert.equal(
        typeof startOrderReconciliation,
        'function'
    );

    assert.equal(
        typeof stopOrderReconciliation,
        'function'
    );

    console.log(
        '[OK] Order reconciliation'
    );

    console.log(
        '\nQUEUE INTEGRATION CHECK SUCCESSFUL\n'
    );
}

main().catch(error => {

    console.error(
        '\nQUEUE INTEGRATION CHECK FAILED'
    );

    console.error(error);

    process.exitCode = 1;
});
