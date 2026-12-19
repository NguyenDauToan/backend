'use strict';

const USER_STATUS = Object.freeze({
    ACTIVE: 'ACTIVE',
    INACTIVE: 'INACTIVE',
    BLOCKED: 'BLOCKED'
});

const PRODUCT_STATUS = Object.freeze({
    DRAFT: 'DRAFT',
    ACTIVE: 'ACTIVE',
    INACTIVE: 'INACTIVE'
});

const ORDER_STATUS = Object.freeze({
    PENDING: 'PENDING',
    CONFIRMED: 'CONFIRMED',
    PROCESSING: 'PROCESSING',
    PACKED: 'PACKED',
    SHIPPING: 'SHIPPING',
    DELIVERED: 'DELIVERED',
    COMPLETED: 'COMPLETED',
    CANCELLED: 'CANCELLED',
    RETURNED: 'RETURNED'
});

const ORDER_PAYMENT_STATUS = Object.freeze({
    UNPAID: 'UNPAID',
    PAID: 'PAID',
    FAILED: 'FAILED',
    PARTIALLY_REFUNDED: 'PARTIALLY_REFUNDED',
    REFUNDED: 'REFUNDED'
});

const PAYMENT_STATUS = Object.freeze({
    PENDING: 'PENDING',
    SUCCESS: 'SUCCESS',
    FAILED: 'FAILED',
    CANCELLED: 'CANCELLED'
});


const DELIVERY_STATUS = Object.freeze({
    PENDING: 'PENDING',
    AVAILABLE: 'AVAILABLE',
    ASSIGNED: 'ASSIGNED',
    PICKED_UP: 'PICKED_UP',
    IN_TRANSIT: 'IN_TRANSIT',
    DELIVERED: 'DELIVERED',
    FAILED: 'FAILED',
    CANCELLED: 'CANCELLED'
});


const REVIEW_STATUS = Object.freeze({
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED',
    HIDDEN: 'HIDDEN'
});

const VOUCHER_USAGE_STATUS = Object.freeze({
    RESERVED: 'RESERVED',
    USED: 'USED',
    CANCELLED: 'CANCELLED'
});

const CONVERSATION_STATUS = Object.freeze({
    WAITING: 'WAITING',
    OPEN: 'OPEN',
    RESOLVED: 'RESOLVED',
    CLOSED: 'CLOSED'
});

const MESSAGE_STATUS = Object.freeze({
    SENT: 'SENT',
    DELIVERED: 'DELIVERED',
    READ: 'READ'
});

const MESSAGE_TYPE = Object.freeze({
    TEXT: 'TEXT',
    IMAGE: 'IMAGE',
    FILE: 'FILE',
    SYSTEM: 'SYSTEM'
});

const TICKET_STATUS = Object.freeze({
    OPEN: 'OPEN',
    IN_PROGRESS: 'IN_PROGRESS',
    WAITING_CUSTOMER: 'WAITING_CUSTOMER',
    RESOLVED: 'RESOLVED',
    CLOSED: 'CLOSED'
});

const TICKET_PRIORITY = Object.freeze({
    LOW: 'LOW',
    MEDIUM: 'MEDIUM',
    HIGH: 'HIGH',
    URGENT: 'URGENT'
});

const TICKET_CATEGORY = Object.freeze({
    ORDER: 'ORDER',
    PAYMENT: 'PAYMENT',
    DELIVERY: 'DELIVERY',
    REFUND: 'REFUND',
    PRODUCT: 'PRODUCT',
    ACCOUNT: 'ACCOUNT',
    OTHER: 'OTHER'
});

const AUDIT_STATUS = Object.freeze({
    SUCCESS: 'SUCCESS',
    FAILED: 'FAILED'
});

const ORDER_TRANSITIONS = Object.freeze({
    [ORDER_STATUS.PENDING]: Object.freeze([
        ORDER_STATUS.CONFIRMED,
        ORDER_STATUS.CANCELLED
    ]),

    [ORDER_STATUS.CONFIRMED]: Object.freeze([
        ORDER_STATUS.PROCESSING,
        ORDER_STATUS.CANCELLED
    ]),

    [ORDER_STATUS.PROCESSING]: Object.freeze([
        ORDER_STATUS.PACKED,
        ORDER_STATUS.CANCELLED
    ]),

    [ORDER_STATUS.PACKED]: Object.freeze([
        ORDER_STATUS.SHIPPING,
        ORDER_STATUS.CANCELLED
    ]),

    [ORDER_STATUS.SHIPPING]: Object.freeze([
        ORDER_STATUS.DELIVERED,
        ORDER_STATUS.RETURNED
    ]),

    [ORDER_STATUS.DELIVERED]: Object.freeze([
        ORDER_STATUS.COMPLETED,
        ORDER_STATUS.RETURNED
    ]),

    [ORDER_STATUS.COMPLETED]: Object.freeze([
        ORDER_STATUS.RETURNED
    ]),

    [ORDER_STATUS.CANCELLED]: Object.freeze([]),

    [ORDER_STATUS.RETURNED]: Object.freeze([])
});

function canTransitionOrder(currentStatus, nextStatus) {
    return ORDER_TRANSITIONS[currentStatus]
        ?.includes(nextStatus) ?? false;
}

const DELIVERY_TRANSITIONS = Object.freeze({

    [DELIVERY_STATUS.PENDING]: Object.freeze([
        DELIVERY_STATUS.AVAILABLE,
        DELIVERY_STATUS.CANCELLED
    ]),

    [DELIVERY_STATUS.AVAILABLE]: Object.freeze([
        DELIVERY_STATUS.ASSIGNED,
        DELIVERY_STATUS.CANCELLED
    ]),

    [DELIVERY_STATUS.ASSIGNED]: Object.freeze([
        DELIVERY_STATUS.AVAILABLE,
        DELIVERY_STATUS.PICKED_UP,
        DELIVERY_STATUS.CANCELLED
    ]),

    [DELIVERY_STATUS.PICKED_UP]: Object.freeze([
        DELIVERY_STATUS.IN_TRANSIT,
        DELIVERY_STATUS.FAILED
    ]),

    [DELIVERY_STATUS.IN_TRANSIT]: Object.freeze([
        DELIVERY_STATUS.DELIVERED,
        DELIVERY_STATUS.FAILED
    ]),

    [DELIVERY_STATUS.DELIVERED]: Object.freeze([]),

    [DELIVERY_STATUS.FAILED]: Object.freeze([
        DELIVERY_STATUS.CANCELLED
    ]),

    [DELIVERY_STATUS.CANCELLED]: Object.freeze([])
});

function canTransitionDelivery(
    currentStatus,
    nextStatus
) {
    const allowedStatuses =
        DELIVERY_TRANSITIONS[currentStatus];

    return Boolean(
        allowedStatuses &&
        allowedStatuses.includes(nextStatus)
    );
}

const ACTIVE_DELIVERY_STATUSES = Object.freeze([
    DELIVERY_STATUS.ASSIGNED,
    DELIVERY_STATUS.PICKED_UP,
    DELIVERY_STATUS.IN_TRANSIT
]);

const TERMINAL_DELIVERY_STATUSES = Object.freeze([
    DELIVERY_STATUS.DELIVERED,
    DELIVERY_STATUS.CANCELLED
]);

function isActiveDeliveryStatus(status) {

    return ACTIVE_DELIVERY_STATUSES.includes(
        status
    );
}

function isTerminalDeliveryStatus(status) {

    return TERMINAL_DELIVERY_STATUSES.includes(
        status
    );
}

module.exports = {
    USER_STATUS,
    PRODUCT_STATUS,
    ORDER_STATUS,
    ORDER_PAYMENT_STATUS,
    PAYMENT_STATUS,
    DELIVERY_STATUS,
    REVIEW_STATUS,
    VOUCHER_USAGE_STATUS,
    CONVERSATION_STATUS,
    MESSAGE_STATUS,
    MESSAGE_TYPE,
    TICKET_STATUS,
    TICKET_PRIORITY,
    TICKET_CATEGORY,
    AUDIT_STATUS,
    ORDER_TRANSITIONS,
    canTransitionOrder,
    DELIVERY_TRANSITIONS,
    canTransitionDelivery,
    ACTIVE_DELIVERY_STATUSES,
    TERMINAL_DELIVERY_STATUSES,
    isActiveDeliveryStatus,
    isTerminalDeliveryStatus
};