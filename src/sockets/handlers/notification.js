
'use strict';

const { z } = require('zod');

const notificationService =
    require('../../services/notification');

const {
    PERMISSIONS,
    SOCKET_EVENTS,
    SOCKET_NAMESPACES
} = require('../../constants');

const {
    emitToUser
} = require('../emitter');

const {
    registerEvent
} = require('../guard');

const emptySchema = z.object({}).strict();

const notificationIdSchema = z.object({

    notificationId: z.string()
        .regex(/^[a-fA-F0-9]{24}$/)

}).strict();

function registerNotificationHandlers(app, socket) {

    // GET UNREAD COUNT
    registerEvent(
        app,
        socket,
        SOCKET_EVENTS.NOTIFICATION_UNREAD_COUNT,
        {
            schema: emptySchema,
            permission: PERMISSIONS.NOTIFICATION_READ,
            max: 30
        },
        async (data, actor) => {

            return notificationService.getUnreadCount(
                actor
            );
        }
    );

    // MARK NOTIFICATION AS READ
    registerEvent(
        app,
        socket,
        SOCKET_EVENTS.NOTIFICATION_READ,
        {
            schema: notificationIdSchema,
            permission: PERMISSIONS.NOTIFICATION_UPDATE,
            max: 60
        },
        async (data, actor) => {

            const result =
                await notificationService.markAsRead(
                    data.notificationId,
                    actor
                );

            const unreadCount =
                await notificationService.getUnreadCount(
                    actor
                );

            emitToUser(
                SOCKET_NAMESPACES.NOTIFICATION,
                actor.id,
                SOCKET_EVENTS.NOTIFICATION_UNREAD_COUNT,
                unreadCount
            );

            return result;
        }
    );
}

module.exports = registerNotificationHandlers;
