
'use strict';

const {
    ROLES,
    SOCKET_ROOMS
} = require('../constants');

const {
    isValidObjectId
} = require('../utils/objectId');

function userRoom(userId) {

    if (!isValidObjectId(userId)) {
        throw new Error('Invalid user ID');
    }

    return SOCKET_ROOMS.user(
        String(userId)
    );
}

function sessionRoom(sessionId) {

    if (!isValidObjectId(sessionId)) {
        throw new Error('Invalid session ID');
    }

    return `session:${sessionId}`;
}

function conversationRoom(conversationId) {

    if (!isValidObjectId(conversationId)) {
        throw new Error('Invalid conversation ID');
    }

    return SOCKET_ROOMS.conversation(
        String(conversationId)
    );
}

function orderRoom(orderId) {

    if (!isValidObjectId(orderId)) {
        throw new Error('Invalid order ID');
    }

    return SOCKET_ROOMS.order(
        String(orderId)
    );
}

function storeRoom(storeId) {

    if (!isValidObjectId(storeId)) {
        throw new Error('Invalid store ID');
    }

    return SOCKET_ROOMS.store(
        String(storeId)
    );
}

async function joinIdentityRooms(socket) {

    const user = socket.data.user;

    if (!user) {
        throw new Error(
            'Socket identity is missing'
        );
    }

    const rooms = [

        userRoom(user.id),

        sessionRoom(user.sessionId)
    ];

    if (user.role === ROLES.SUPPORT) {

        rooms.push(
            SOCKET_ROOMS.support()
        );
    }

    if (user.role === ROLES.MANAGER) {

        rooms.push(
            SOCKET_ROOMS.managers()
        );
    }

    await socket.join(rooms);

    return rooms;
}

module.exports = {
    userRoom,
    sessionRoom,
    conversationRoom,
    orderRoom,
    storeRoom,
    joinIdentityRooms
};
