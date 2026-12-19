
'use strict';

const { z } = require('zod');

const chatService = require('../../services/chat');

const chatValidator = require('../../validators/chat');

const {
    Conversation
} = require('../../models');

const {
    ROLES,
    PERMISSIONS,
    SOCKET_EVENTS,
    SOCKET_NAMESPACES
} = require('../../constants');

const {
    conversationRoom
} = require('../rooms');

const {
    emitToUser
} = require('../emitter');

const {
    registerEvent
} = require('../guard');

const conversationSchema = z.object({

    conversationId: z.string()
        .regex(/^[a-fA-F0-9]{24}$/)

}).strict();

async function emitToParticipants(
    conversationId,
    event,
    data,
    excludeUserId = null
) {
    const conversation = await Conversation
        .findById(conversationId)
        .select('customerId supportId')
        .lean()
        .exec();

    if (!conversation) {
        return;
    }

    const participants = new Set(

        [
            conversation.customerId,
            conversation.supportId
        ]
            .filter(Boolean)
            .map(String)
    );

    for (const userId of participants) {

        if (userId === excludeUserId) {
            continue;
        }

        emitToUser(
            SOCKET_NAMESPACES.CHAT,
            userId,
            event,
            data
        );
    }
}

function registerChatHandlers(app, socket) {

    // JOIN CONVERSATION
    registerEvent(
        app,
        socket,
        SOCKET_EVENTS.CHAT_JOIN,
        {
            schema: conversationSchema,
            max: 30
        },
        async (data, actor) => {

            await chatService.getConversation(
                data.conversationId,
                actor
            );

            await socket.join(
                conversationRoom(data.conversationId)
            );

            return {
                conversationId: data.conversationId,
                joined: true
            };
        }
    );

    // LEAVE CONVERSATION
    registerEvent(
        app,
        socket,
        SOCKET_EVENTS.CHAT_LEAVE,
        {
            schema: conversationSchema,
            max: 30
        },
        async data => {

            await socket.leave(
                conversationRoom(data.conversationId)
            );

            return {
                conversationId: data.conversationId,
                joined: false
            };
        }
    );

    // SEND MESSAGE
    registerEvent(
        app,
        socket,
        SOCKET_EVENTS.CHAT_MESSAGE_SEND,
        {
            schema: chatValidator.sendMessageSchema,
            permission: PERMISSIONS.CHAT_SEND,
            max: 60
        },
        async (data, actor) => {

            // Text messages only in this phase.
            if (data.type !== 'TEXT') {

                const error = new Error(
                    'Chỉ hỗ trợ tin nhắn văn bản qua Socket'
                );

                error.statusCode = 400;
                error.code = 'BAD_REQUEST';

                throw error;
            }

            const message = await chatService.sendMessage(
                data,
                actor
            );

            // Broadcast is performed by Chat Service
            // after successful database commit.

            return message;
        }
    );

    // TYPING START / STOP
    const typingEvents = [
        SOCKET_EVENTS.CHAT_TYPING_START,
        SOCKET_EVENTS.CHAT_TYPING_STOP
    ];

    for (const event of typingEvents) {

        registerEvent(
            app,
            socket,
            event,
            {
                schema: conversationSchema,
                permission: PERMISSIONS.CHAT_SEND,
                max: 120
            },
            async (data, actor) => {

                await chatService.getConversation(
                    data.conversationId,
                    actor
                );

                await emitToParticipants(
                    data.conversationId,
                    event,
                    {
                        conversationId:
                            data.conversationId,

                        userId: actor.id,

                        fullName: actor.fullName
                    },
                    actor.id
                );

                return null;
            }
        );
    }

    // MARK AS READ
    registerEvent(
        app,
        socket,
        SOCKET_EVENTS.CHAT_MESSAGE_READ,
        {
            schema: conversationSchema,
            roles: [
                ROLES.CUSTOMER,
                ROLES.SUPPORT,
                ROLES.MANAGER
            ],
            max: 60
        },
        async (data, actor) => {

            const result =
                await chatService.markAsRead(
                    data.conversationId,
                    actor
                );

            await emitToParticipants(
                data.conversationId,
                SOCKET_EVENTS.CHAT_MESSAGE_READ,
                {
                    conversationId:
                        data.conversationId,

                    userId: actor.id,

                    readAt: new Date().toISOString()
                }
            );

            return result;
        }
    );
}

module.exports = registerChatHandlers;
