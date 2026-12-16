'use strict';

const QUEUE_NAMES = Object.freeze({
    EMAIL: 'email',
    NOTIFICATION: 'notification',
    ORDER: 'order',
    PAYMENT: 'payment',
    INVENTORY: 'inventory',
    IMAGE: 'image',
    ANALYTICS: 'analytics'
});

const QUEUE_VALUES = Object.freeze(
    Object.values(QUEUE_NAMES)
);

const QUEUE_PRIORITY = Object.freeze({
    CRITICAL: 1,
    HIGH: 5,
    NORMAL: 10,
    LOW: 20
});

module.exports = {
    QUEUE_NAMES,
    QUEUE_VALUES,
    QUEUE_PRIORITY
};