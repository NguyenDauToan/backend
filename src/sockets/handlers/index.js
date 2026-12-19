
'use strict';

const {
    SOCKET_NAMESPACES
} = require('../../constants');

const registerChatHandlers =
    require('./chat');

const registerNotificationHandlers =
    require('./notification');

const registerOrderHandlers =
    require('./order');

const registerDeliveryHandlers =
    require('./delivery');

const handlers = Object.freeze({

    [SOCKET_NAMESPACES.CHAT]:
        registerChatHandlers,

    [SOCKET_NAMESPACES.NOTIFICATION]:
        registerNotificationHandlers,

    [SOCKET_NAMESPACES.ORDER]:
        registerOrderHandlers,

    [SOCKET_NAMESPACES.DELIVERY]:
        registerDeliveryHandlers
});

function registerSocketHandlers(
    app,
    socket,
    namespace
) {

    const register = handlers[namespace];

    if (typeof register !== 'function') {

        throw new Error(
            `Socket handler not found: ${namespace}`
        );
    }

    register(app, socket);
}

module.exports = registerSocketHandlers;
