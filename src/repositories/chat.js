'use strict';

const BaseRepository = require('./base');

const {
    Conversation,
    Message,
    SupportTicket
} = require('../models');

const {
    CONVERSATION_STATUS,
    MESSAGE_STATUS,
    TICKET_STATUS
} = require('../constants');

const {
    buildCursorFilter,
    buildCursorResult
} = require('../utils/pagination');

class ChatRepository {
    constructor() {
        this.conversations =
            new BaseRepository(Conversation);

        this.messages =
            new BaseRepository(Message);

        this.tickets =
            new BaseRepository(SupportTicket);
    }

    // ==========================
    // CONVERSATIONS
    // ==========================

    async createConversation(
        data,
        options = {}
    ) {
        return this.conversations.create(
            {
                customerId: data.customerId,

                orderId: data.orderId,

                subject: data.subject,

                status:
                    CONVERSATION_STATUS.WAITING
            },
            options
        );
    }

    async findConversationById(
        conversationId,
        options = {}
    ) {
        return this.conversations.findById(
            conversationId,
            options
        );
    }

    async findCustomerConversation(
        conversationId,
        customerId,
        options = {}
    ) {
        return this.conversations.findOne(
            {
                _id: conversationId,

                customerId
            },
            options
        );
    }

    async findCustomerConversations(
        customerId,
        options = {}
    ) {
        return this.conversations.paginate(
            {
                customerId
            },
            {
                ...options,

                sort: {
                    lastMessageAt: -1,
                    _id: -1
                }
            }
        );
    }

    async findSupportConversations(
        supportId,
        options = {}
    ) {
        return this.conversations.paginate(
            {
                supportId,

                status: {
                    $in: [
                        CONVERSATION_STATUS.OPEN,

                        CONVERSATION_STATUS.WAITING
                    ]
                }
            },
            {
                ...options,

                sort: {
                    lastMessageAt: -1,
                    _id: -1
                }
            }
        );
    }

    async findWaitingConversations(
        options = {}
    ) {
        return this.conversations.paginate(
            {
                status:
                    CONVERSATION_STATUS.WAITING,

                supportId: null
            },
            {
                ...options,

                sort: {
                    createdAt: 1,
                    _id: 1
                }
            }
        );
    }

    async assignConversation(
        conversationId,
        supportId,
        options = {}
    ) {
        return this.conversations.updateOne(
            {
                _id: conversationId,

                supportId: null,

                status:
                    CONVERSATION_STATUS.WAITING
            },
            {
                $set: {
                    supportId,

                    status:
                        CONVERSATION_STATUS.OPEN
                }
            },
            options
        );
    }

    async updateLastMessage(
        conversationId,
        content,
        senderRole,
        options = {}
    ) {
        if (
            ![
                'CUSTOMER',
                'SUPPORT',
                'MANAGER'
            ].includes(senderRole)
        ) {
            throw new Error(
                'Invalid sender role'
            );
        }

        const unreadField =
            senderRole === 'CUSTOMER'
                ? 'supportUnreadCount'
                : 'customerUnreadCount';

        return this.conversations.updateOne(
            {
                _id: conversationId,

                status: {
                    $in: [
                        CONVERSATION_STATUS.WAITING,

                        CONVERSATION_STATUS.OPEN
                    ]
                }
            },
            {
                $set: {
                    lastMessage:
                        String(content).slice(0, 500),

                    lastMessageAt: new Date()
                },

                $inc: {
                    [unreadField]: 1
                }
            },
            options
        );
    }

    async resetUnreadCount(
        conversationId,
        role,
        options = {}
    ) {
        if (
            ![
                'CUSTOMER',
                'SUPPORT',
                'MANAGER'
            ].includes(role)
        ) {
            throw new Error('Invalid role');
        }

        const field =
            role === 'CUSTOMER'
                ? 'customerUnreadCount'
                : 'supportUnreadCount';

        return this.conversations.updateById(
            conversationId,
            {
                $set: {
                    [field]: 0
                }
            },
            options
        );
    }

    async closeConversation(
        conversationId,
        options = {}
    ) {
        return this.conversations.updateOne(
            {
                _id: conversationId,

                status: {
                    $in: [
                        CONVERSATION_STATUS.WAITING,

                        CONVERSATION_STATUS.OPEN,

                        CONVERSATION_STATUS.RESOLVED
                    ]
                }
            },
            {
                $set: {
                    status:
                        CONVERSATION_STATUS.CLOSED,

                    closedAt: new Date()
                }
            },
            options
        );
    }

    // ==========================
    // MESSAGES
    // ==========================

    async createMessage(
        data,
        options = {}
    ) {
        return this.messages.create(
            {
                conversationId:
                    data.conversationId,

                senderId: data.senderId,

                clientMessageId:
                    data.clientMessageId,

                type: data.type,

                content: data.content,

                attachments:
                    data.attachments || [],

                replyTo: data.replyTo,

                status: MESSAGE_STATUS.SENT
            },
            options
        );
    }

    async findByClientMessageId(
        conversationId,
        senderId,
        clientMessageId,
        options = {}
    ) {
        return this.messages.findOne(
            {
                conversationId,

                senderId,

                clientMessageId
            },
            options
        );
    }

    async findMessageById(
        messageId,
        conversationId,
        options = {}
    ) {
        return this.messages.findOne(
            {
                _id: messageId,

                conversationId,

                deletedAt: null
            },
            options
        );
    }

    async findMessages(
        conversationId,
        query = {},
        options = {}
    ) {
        const limit = query.limit ?? 20;

        if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            throw new RangeError(
                'Invalid message limit'
            );
        }

        const filter = {
            conversationId,

            deletedAt: null
        };

        if (query.cursor) {
            Object.assign(
                filter,

                buildCursorFilter(query.cursor)
            );
        }

        const messages = await Message.find(
            filter
        )
            .select(
                '_id conversationId senderId ' +
                'clientMessageId type content ' +
                'attachments replyTo status ' +
                'readAt editedAt createdAt'
            )
            .sort({
                createdAt: -1,
                _id: -1
            })
            .limit(limit + 1)
            .session(options.session || null)
            .lean()
            .exec();

        return buildCursorResult(
            messages,
            limit
        );
    }

    async markDelivered(
        messageId,
        conversationId,
        options = {}
    ) {
        return this.messages.updateOne(
            {
                _id: messageId,

                conversationId,

                deletedAt: null,

                status: MESSAGE_STATUS.SENT
            },
            {
                $set: {
                    status:
                        MESSAGE_STATUS.DELIVERED
                }
            },
            options
        );
    }

    async markMessagesRead(
        conversationId,
        senderIds,
        readBefore,
        options = {}
    ) {
        if (
            !Array.isArray(senderIds) ||
            senderIds.length === 0
        ) {
            throw new Error(
                'Sender IDs are required'
            );
        }

        const cutoff = new Date(readBefore);

        if (
            !Number.isFinite(cutoff.getTime())
        ) {
            throw new Error(
                'Invalid read cutoff'
            );
        }

        return this.messages.updateMany(
            {
                conversationId,

                senderId: {
                    $in: senderIds
                },

                deletedAt: null,

                createdAt: {
                    $lte: cutoff
                },

                status: {
                    $in: [
                        MESSAGE_STATUS.SENT,

                        MESSAGE_STATUS.DELIVERED
                    ]
                }
            },
            {
                $set: {
                    status: MESSAGE_STATUS.READ,

                    readAt: new Date()
                }
            },
            options
        );
    }

    async editMessage(
        messageId,
        conversationId,
        senderId,
        content,
        options = {}
    ) {
        return this.messages.updateOne(
            {
                _id: messageId,

                conversationId,

                senderId,

                type: 'TEXT',

                deletedAt: null
            },
            {
                $set: {
                    content,

                    editedAt: new Date()
                }
            },
            options
        );
    }

    async deleteMessage(
        messageId,
        conversationId,
        senderId,
        options = {}
    ) {
        return this.messages.updateOne(
            {
                _id: messageId,

                conversationId,

                senderId,

                deletedAt: null
            },
            {
                $set: {
                    deletedAt: new Date()
                }
            },
            options
        );
    }

    // ==========================
    // SUPPORT TICKETS
    // ==========================

    async createTicket(
        data,
        options = {}
    ) {
        return this.tickets.create(
            {
                ticketCode: data.ticketCode,

                customerId: data.customerId,

                orderId: data.orderId,

                conversationId:
                    data.conversationId,

                subject: data.subject,

                description: data.description,

                category: data.category,

                priority: data.priority,

                status: TICKET_STATUS.OPEN
            },
            options
        );
    }

    async findTicketById(
        ticketId,
        options = {}
    ) {
        return this.tickets.findById(
            ticketId,
            options
        );
    }

    async findCustomerTicket(
        ticketId,
        customerId,
        options = {}
    ) {
        return this.tickets.findOne(
            {
                _id: ticketId,

                customerId
            },
            options
        );
    }

    async findCustomerTickets(
        customerId,
        options = {}
    ) {
        return this.tickets.paginate(
            { customerId },
            {
                ...options,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    async findTickets(
        query = {},
        options = {}
    ) {
        const filter = {};

        for (const field of [
            'customerId',
            'assignedTo',
            'status',
            'priority',
            'category'
        ]) {
            if (query[field] !== undefined) {
                filter[field] = query[field];
            }
        }

        return this.tickets.paginate(
            filter,
            {
                ...options,

                page: query.page ?? 1,

                limit: query.limit ?? 20,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    async assignTicket(
        ticketId,
        staffId,
        options = {}
    ) {
        return this.tickets.updateOne(
            {
                _id: ticketId,

                assignedTo: null,

                status: TICKET_STATUS.OPEN
            },
            {
                $set: {
                    assignedTo: staffId,

                    status:
                        TICKET_STATUS.IN_PROGRESS
                }
            },
            options
        );
    }

    async updateTicketStatus(
        ticketId,
        expectedStatus,
        newStatus,
        resolution,
        options = {}
    ) {
        const update = {
            status: newStatus
        };

        if (resolution !== undefined) {
            update.resolution = resolution;
        }

        if (
            newStatus === TICKET_STATUS.RESOLVED
        ) {
            update.resolvedAt = new Date();
        }

        if (
            newStatus === TICKET_STATUS.CLOSED
        ) {
            update.closedAt = new Date();
        }

        return this.tickets.updateOne(
            {
                _id: ticketId,

                status: expectedStatus
            },
            {
                $set: update
            },
            options
        );
    }
}

module.exports = new ChatRepository();