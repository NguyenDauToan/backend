
'use strict';

const {
    Conversation
} = require('../models');

const {
    SOCKET_NAMESPACES,
    SOCKET_EVENTS
} = require('../constants');

const {
    emitToUser,
    emitToManagers,
    emitToSupport
} = require('./emitter');

async function publishChatMessage(
    conversationId,
    message
) {

    const conversation = await Conversation
        .findById(conversationId)
        .select('customerId supportId')
        .lean()
        .exec();

    if (!conversation) {
        return;
    }

    const recipients = new Set(

        [
            conversation.customerId,
            conversation.supportId
        ]
            .filter(Boolean)
            .map(String)
    );

    const payload = {

        conversationId:
            String(conversationId),

        message
    };

    for (const userId of recipients) {

        emitToUser(
            SOCKET_NAMESPACES.CHAT,
            userId,
            SOCKET_EVENTS.CHAT_MESSAGE_NEW,
            payload
        );
    }
}

function publishNotification(
    userId,
    notification
) {

    emitToUser(
        SOCKET_NAMESPACES.NOTIFICATION,
        String(userId),
        SOCKET_EVENTS.NOTIFICATION_NEW,
        notification
    );
}

function publishOrderCreated(order) {

    const payload = {

        orderId: String(order._id),

        orderCode: order.orderCode,

        status: order.status,

        totalAmount: order.totalAmount
    };

    emitToManagers(
        SOCKET_NAMESPACES.ORDER,
        SOCKET_EVENTS.ORDER_CREATED,
        payload
    );

    emitToUser(
        SOCKET_NAMESPACES.ORDER,
        String(order.userId),
        SOCKET_EVENTS.ORDER_CREATED,
        payload
    );
}

function publishOrderUpdated(order) {

    const payload = {

        orderId: String(order._id),

        orderCode: order.orderCode,

        status: order.status,

        paymentStatus: order.paymentStatus,

        updatedAt: order.updatedAt
    };

    emitToUser(
        SOCKET_NAMESPACES.ORDER,
        String(order.userId),
        SOCKET_EVENTS.ORDER_UPDATED,
        payload
    );

    emitToManagers(
        SOCKET_NAMESPACES.ORDER,
        SOCKET_EVENTS.ORDER_UPDATED,
        payload
    );

    emitToSupport(
        SOCKET_NAMESPACES.ORDER,
        SOCKET_EVENTS.ORDER_UPDATED,
        payload
    );
}

function publishPaymentUpdated(order, event) {

    const allowedEvents = [
        SOCKET_EVENTS.PAYMENT_SUCCESS,
        SOCKET_EVENTS.PAYMENT_FAILED,
        SOCKET_EVENTS.PAYMENT_REFUNDED
    ];

    if (!allowedEvents.includes(event)) {

        throw new Error(
            'Invalid payment event'
        );
    }

    const payload = {

        orderId: String(order._id),

        paymentStatus: order.paymentStatus
    };

    emitToUser(
        SOCKET_NAMESPACES.ORDER,
        String(order.userId),
        event,
        payload
    );

    emitToManagers(
        SOCKET_NAMESPACES.ORDER,
        event,
        payload
    );
}


function publishDeliveryLocation(
    order,
    delivery
) {

    const coordinates =
        delivery.currentLocation?.coordinates;

    if (
        !Array.isArray(coordinates) ||
        coordinates.length !== 2
    ) {
        return false;
    }

    const [longitude, latitude] = coordinates;

    if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
    ) {
        return false;
    }

    const payload = {

        orderId: String(order._id),

        status: delivery.status,

        currentLocation: {
            type: 'Point',
            coordinates: [
                longitude,
                latitude
            ]
        },

        latitude,

        longitude,

        lastLocationUpdatedAt:
            delivery.lastLocationUpdatedAt
    };

    emitToUser(
        SOCKET_NAMESPACES.DELIVERY,
        String(order.userId),
        SOCKET_EVENTS.DELIVERY_LOCATION_UPDATED,
        payload
    );

    emitToManagers(
        SOCKET_NAMESPACES.DELIVERY,
        SOCKET_EVENTS.DELIVERY_LOCATION_UPDATED,
        payload
    );

    return true;
}


async function safePublish(
    logger,
    operation
) {

    try {

        await operation();

        return true;

    } catch (error) {

        logger.warn({
            err: error
        }, 'Realtime publishing failed');

        return false;
    }
}

module.exports = {
    publishChatMessage,
    publishNotification,
    publishOrderCreated,
    publishOrderUpdated,
    publishPaymentUpdated,
    publishDeliveryLocation,
    safePublish
};
