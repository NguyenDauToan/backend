'use strict';

const SOCKET_NAMESPACES = Object.freeze({
    CHAT: '/chat',
    NOTIFICATION: '/notification',
    ORDER: '/order',
    DELIVERY: '/delivery',
    SHIPPER: '/shipper'
});

const SOCKET_EVENTS = Object.freeze({
    // Connection
    CONNECTION: 'connection',
    DISCONNECT: 'disconnect',
    CONNECT_ERROR: 'connect_error',

    // User
    USER_ONLINE: 'user:online',
    USER_OFFLINE: 'user:offline',

    // Chat
    CHAT_JOIN: 'chat:join',
    CHAT_LEAVE: 'chat:leave',

    CHAT_MESSAGE_SEND: 'chat:message:send',
    CHAT_MESSAGE_NEW: 'chat:message:new',
    CHAT_MESSAGE_DELIVERED: 'chat:message:delivered',
    CHAT_MESSAGE_READ: 'chat:message:read',
    CHAT_MESSAGE_UPDATED: 'chat:message:updated',
    CHAT_MESSAGE_DELETED: 'chat:message:deleted',

    CHAT_TYPING_START: 'chat:typing:start',
    CHAT_TYPING_STOP: 'chat:typing:stop',

    CONVERSATION_CREATED: 'conversation:created',
    CONVERSATION_UPDATED: 'conversation:updated',
    CONVERSATION_ASSIGNED: 'conversation:assigned',
    CONVERSATION_CLOSED: 'conversation:closed',

    // Notification
    NOTIFICATION_NEW: 'notification:new',
    NOTIFICATION_READ: 'notification:read',
    NOTIFICATION_UNREAD_COUNT: 'notification:unread-count',

    // Order
    ORDER_JOIN: 'order:join',
    ORDER_LEAVE: 'order:leave',
    ORDER_CREATED: 'order:created',
    ORDER_UPDATED: 'order:updated',
    ORDER_STATUS_CHANGED: 'order:status-changed',
    ORDER_CANCELLED: 'order:cancelled',

    // Payment
    PAYMENT_SUCCESS: 'payment:success',
    PAYMENT_FAILED: 'payment:failed',
    PAYMENT_REFUNDED: 'payment:refunded',

    // Delivery
    DELIVERY_JOIN: 'delivery:join',
    DELIVERY_LEAVE: 'delivery:leave',
    DELIVERY_LOCATION_UPDATED: 'delivery:location-updated',
    DELIVERY_STATUS_CHANGED: 'delivery:status-changed',

    // Inventory
    INVENTORY_UPDATED: 'inventory:updated',
    INVENTORY_LOW_STOCK: 'inventory:low-stock',

    // Support
    TICKET_CREATED: 'ticket:created',
    TICKET_UPDATED: 'ticket:updated',

    // Error
    SOCKET_ERROR: 'socket:error',

    // ==========================================
    // SHIPPER PRESENCE
    // ==========================================

    SHIPPER_HEARTBEAT:
        'shipper:heartbeat',

    SHIPPER_AVAILABILITY_UPDATE:
        'shipper:availability-update',

    SHIPPER_AVAILABILITY_UPDATED:
        'shipper:availability-updated',

    // ==========================================
    // AVAILABLE DELIVERIES
    // ==========================================

    SHIPPER_DELIVERY_AVAILABLE:
        'shipper:delivery-available',

    SHIPPER_DELIVERY_REMOVED:
        'shipper:delivery-removed',

    SHIPPER_DELIVERY_ACCEPTED:
        'shipper:delivery-accepted',

    SHIPPER_DELIVERY_RELEASED:
        'shipper:delivery-released',

    SHIPPER_DELIVERY_REVOKED:
        'shipper:delivery-revoked',

    // ==========================================
    // DELIVERY TRACKING
    // ==========================================

    SHIPPER_DELIVERY_PICKED_UP:
        'shipper:delivery-picked-up',

    SHIPPER_DELIVERY_STARTED:
        'shipper:delivery-started',

    SHIPPER_LOCATION_UPDATE:
        'shipper:location-update',

    SHIPPER_LOCATION_UPDATED:
        'shipper:location-updated',

    SHIPPER_DELIVERY_COMPLETED:
        'shipper:delivery-completed',

    SHIPPER_DELIVERY_FAILED:
        'shipper:delivery-failed',

    // ==========================================
    // COD
    // ==========================================

    SHIPPER_COD_REPORTED:
        'shipper:cod-reported',

    SHIPPER_COD_RECONCILED:
        'shipper:cod-reconciled',

});

const SOCKET_ROOMS = Object.freeze({
    user: userId =>
        `user:${userId}`,

    conversation: conversationId =>
        `conversation:${conversationId}`,

    order: orderId =>
        `order:${orderId}`,

    store: storeId =>
        `store:${storeId}`,

    support: () =>
        'staff:support',

    managers: () =>
        'staff:managers',

    shipper: (userId) =>
        `shipper:${String(userId)}`,

    storeShippers: (storeId) =>
        `store:${String(storeId)}:shippers`,

    storeAvailableDeliveries: (storeId) =>
        `store:${String(storeId)}:available-deliveries`,

    delivery: (deliveryId) =>
        `delivery:${String(deliveryId)}`,

});

module.exports = {
    SOCKET_NAMESPACES,
    SOCKET_EVENTS,
    SOCKET_ROOMS
};