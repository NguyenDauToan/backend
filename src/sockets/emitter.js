
'use strict';

const {
    SOCKET_NAMESPACES,
    SOCKET_ROOMS
} = require('../constants');

const {
    userRoom,
    sessionRoom,
    conversationRoom,
    orderRoom,
    storeRoom
} = require('./rooms');

let ioInstance = null;

const allowedNamespaces = new Set(
    Object.values(SOCKET_NAMESPACES)
);

function setSocketServer(io) {

    if (
        ioInstance &&
        ioInstance !== io
    ) {
        throw new Error(
            'Socket server is already initialized'
        );
    }

    ioInstance = io;
}

function getSocketServer() {

    return ioInstance;
}

function isSocketInitialized() {

    return ioInstance !== null;
}

function clearSocketServer() {

    ioInstance = null;
}

function emitToRoom(
    namespace,
    room,
    event,
    data
) {

    if (!allowedNamespaces.has(namespace)) {
        throw new Error(
            'Invalid socket namespace'
        );
    }

    if (!ioInstance) {
        return false;
    }

    ioInstance
        .of(namespace)
        .to(room)
        .emit(event, data);

    return true;
}

function emitToUser(
    namespace,
    userId,
    event,
    data
) {

    return emitToRoom(
        namespace,
        userRoom(userId),
        event,
        data
    );
}

function emitToConversation(
    conversationId,
    event,
    data
) {

    return emitToRoom(
        SOCKET_NAMESPACES.CHAT,
        conversationRoom(conversationId),
        event,
        data
    );
}

function emitToOrder(
    orderId,
    event,
    data
) {

    return emitToRoom(
        SOCKET_NAMESPACES.ORDER,
        orderRoom(orderId),
        event,
        data
    );
}

function emitToDelivery(
    orderId,
    event,
    data
) {

    return emitToRoom(
        SOCKET_NAMESPACES.DELIVERY,
        orderRoom(orderId),
        event,
        data
    );
}

function emitToStore(
    namespace,
    storeId,
    event,
    data
) {

    return emitToRoom(
        namespace,
        storeRoom(storeId),
        event,
        data
    );
}

function emitToManagers(
    namespace,
    event,
    data
) {

    return emitToRoom(
        namespace,
        SOCKET_ROOMS.managers(),
        event,
        data
    );
}

function emitToSupport(
    namespace,
    event,
    data
) {

    return emitToRoom(
        namespace,
        SOCKET_ROOMS.support(),
        event,
        data
    );
}

function disconnectUser(userId) {

    if (!ioInstance) {
        return false;
    }

    for (const namespace of allowedNamespaces) {

        ioInstance
            .of(namespace)
            .in(userRoom(userId))
            .disconnectSockets(true);
    }

    return true;
}

function disconnectSession(sessionId) {

    if (!ioInstance) {
        return false;
    }

    for (const namespace of allowedNamespaces) {

        ioInstance
            .of(namespace)
            .in(sessionRoom(sessionId))
            .disconnectSockets(true);
    }

    return true;
}

module.exports = {
    setSocketServer,
    getSocketServer,
    isSocketInitialized,
    clearSocketServer,

    emitToUser,
    emitToConversation,
    emitToOrder,
    emitToDelivery,
    emitToStore,
    emitToManagers,
    emitToSupport,

    disconnectUser,
    disconnectSession
};
