'use strict';

const SOCKET_NAMESPACES = Object.freeze({
    CHAT: '/chat',
    NOTIFICATION: '/notification',
    ORDER: '/order',
    DELIVERY: '/delivery'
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
    SOCKET_ERROR: 'socket:error'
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
        'staff:managers'
});

module.exports = {
    SOCKET_NAMESPACES,
    SOCKET_EVENTS,
    SOCKET_ROOMS
};