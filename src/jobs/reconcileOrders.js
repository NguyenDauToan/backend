
'use strict';

const {
    Order
} = require('../models');

const {
    ORDER_STATUS,
    ORDER_PAYMENT_STATUS
} = require('../constants');

const {
    createLogger
} = require('../utils/logger');

const orderService = require(
    '../services/order'
);

const logger = createLogger(
    'order-reconciliation'
);

const INTERVAL_MS = 60000;

const BATCH_SIZE = 100;

let timer = null;

let runningTask = null;

// ==========================================
// RECONCILE EXPIRED ORDERS
// ==========================================

async function reconcileExpiredOrders() {

    const orders = await Order.find({
        status: ORDER_STATUS.PENDING,

        paymentStatus:
            ORDER_PAYMENT_STATUS.UNPAID,

        expiresAt: {
            $type: 'date',

            $lte: new Date()
        }
    })
        .select('_id expiresAt')
        .sort({
            expiresAt: 1,
            _id: 1
        })
        .limit(BATCH_SIZE)
        .lean()
        .exec();

    let expired = 0;

    let failed = 0;

    for (const order of orders) {

        try {

            const result =
                await orderService.expirePendingOrder(
                    order._id,

                    order.expiresAt.getTime()
                );

            if (result.expired) {
                expired++;
            }

        } catch (error) {

            failed++;

            logger.error(
                {
                    err: error,

                    orderId: String(order._id)
                },
                'Order reconciliation failed'
            );
        }
    }

    const result = {
        scanned: orders.length,

        expired,

        failed
    };

    if (orders.length > 0) {

        logger.info(
            result,
            'Order reconciliation completed'
        );
    }

    return result;
}

// ==========================================
// RUN RECONCILIATION
// ==========================================

function runReconciliation() {

    if (runningTask) {
        return runningTask;
    }

    runningTask = reconcileExpiredOrders()
        .catch(error => {

            logger.error(
                { err: error },
                'Order reconciliation error'
            );

            return null;
        })
        .finally(() => {
            runningTask = null;
        });

    return runningTask;
}

// ==========================================
// START RECONCILIATION
// ==========================================

function startOrderReconciliation() {

    if (timer) {
        return;
    }

    timer = setInterval(
        runReconciliation,

        INTERVAL_MS
    );

    timer.unref();

    void runReconciliation();

    logger.info(
        {
            intervalMs: INTERVAL_MS,

            batchSize: BATCH_SIZE
        },
        'Order reconciliation started'
    );
}

// ==========================================
// STOP RECONCILIATION
// ==========================================

async function stopOrderReconciliation() {

    if (timer) {

        clearInterval(timer);

        timer = null;
    }

    if (runningTask) {

        await runningTask;
    }

    logger.info(
        'Order reconciliation stopped'
    );
}

module.exports = {
    reconcileExpiredOrders,

    startOrderReconciliation,

    stopOrderReconciliation
};
