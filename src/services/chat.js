
'use strict';

const mongoose = require('mongoose');

const {
    User,
    Order,
    Conversation,
    Message,
    SupportTicket
} = require('../models');

const {
    publishChatMessage,
    safePublish
} = require('../sockets/publisher');

const {
    ROLES,
    ERROR_CODES
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ForbiddenError,
    ConflictError
} = require('../errors');

const {
    generateTicketCode
} = require('../utils/orderCode');

const {
    buildCursorFilter,
    buildCursorResult
} = require('../utils/pagination');

class ChatService {

    // ==========================
    // HELPERS
    // ==========================

    assertCustomer(actor) {
        if (!actor || actor.role !== ROLES.CUSTOMER) {
            throw new ForbiddenError();
        }
    }

    assertStaff(actor) {
        if (!actor || ![
            ROLES.MANAGER,
            ROLES.SUPPORT
        ].includes(actor.role)) {
            throw new ForbiddenError();
        }
    }

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError();
        }
    }

    getAccessFilter(actor) {
        if (!actor) {
            throw new ForbiddenError();
        }

        switch (actor.role) {
            case ROLES.CUSTOMER:
                return {
                    customerId: actor.id
                };

            case ROLES.SUPPORT:
                return {
                    supportId: actor.id
                };

            case ROLES.MANAGER:
                return {};

            default:
                throw new ForbiddenError();
        }
    }

    async getConversationDocument(
        conversationId,
        actor,
        session = null
    ) {
        const conversation =
            await Conversation.findOne({
                _id: conversationId,

                ...this.getAccessFilter(actor)
            })
                .session(session)
                .exec();

        if (!conversation) {
            throw new NotFoundError(
                'Không tìm thấy cuộc hội thoại',
                ERROR_CODES.CONVERSATION_NOT_FOUND
            );
        }

        return conversation;
    }

    async validateCustomerOrder(
        orderId,
        userId,
        session = null
    ) {
        if (!orderId) {
            return;
        }

        const order = await Order.exists({
            _id: orderId,

            userId
        }).session(session);

        if (!order) {
            throw new NotFoundError(
                'Không tìm thấy đơn hàng'
            );
        }
    }

    async paginate(model, filter, query = {}) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 20;
        const skip = (page - 1) * limit;

        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100 ||
            skip > 10000
        ) {
            throw new BadRequestError(
                'Phân trang không hợp lệ'
            );
        }

        const [items, total] = await Promise.all([
            model.find(filter)
                .sort({
                    updatedAt: -1,
                    _id: -1
                })
                .skip(skip)
                .limit(limit)
                .lean()
                .exec(),

            model.countDocuments(filter)
        ]);

        return {
            items,

            pagination: {
                page,
                limit,
                total,

                totalPages: Math.ceil(total / limit)
            }
        };
    }

    // ==========================
    // CREATE CONVERSATION
    // ==========================

    async createConversation(data, actor) {
        this.assertCustomer(actor);

        return mongoose.connection.transaction(
            async session => {
                const owner = await User.updateOne(
                    {
                        _id: actor.id,

                        status: 'ACTIVE',

                        deletedAt: null
                    },
                    {
                        $inc: { __v: 1 }
                    },
                    { session }
                );

                if (!owner.matchedCount) {
                    throw new ForbiddenError();
                }

                await this.validateCustomerOrder(
                    data.orderId,
                    actor.id,
                    session
                );

                const filter = {
                    customerId: actor.id,

                    orderId: data.orderId || null,

                    status: {
                        $in: ['WAITING', 'OPEN']
                    }
                };

                const existing =
                    await Conversation.findOne(filter)
                        .session(session)
                        .lean()
                        .exec();

                if (existing) {
                    return existing;
                }

                const conversation = new Conversation({
                    customerId: actor.id,

                    orderId: data.orderId || null,

                    subject:
                        data.subject || 'Hỗ trợ khách hàng',

                    status: 'WAITING',

                    customerUnreadCount: 0,

                    supportUnreadCount: 0
                });

                await conversation.save({ session });

                return conversation.toObject();
            }
        );
    }

    // ==========================
    // GET CONVERSATIONS
    // ==========================

    async getConversations(query = {}, actor) {
        const filter = this.getAccessFilter(actor);

        if (query.status) {
            filter.status = query.status;
        }

        return this.paginate(
            Conversation,
            filter,
            query
        );
    }

    // ==========================
    // WAITING CONVERSATIONS
    // ==========================

    async getWaitingConversations(query, actor) {
        this.assertStaff(actor);

        return this.paginate(
            Conversation,
            {
                status: 'WAITING',

                supportId: null
            },
            query
        );
    }

    // ==========================
    // GET CONVERSATION
    // ==========================

    async getConversation(conversationId, actor) {
        const conversation =
            await this.getConversationDocument(
                conversationId,
                actor
            );

        return conversation.toObject();
    }

    // ==========================
    // ASSIGN CONVERSATION
    // ==========================

    async assignConversation(
        conversationId,
        supportId,
        actor
    ) {
        this.assertStaff(actor);

        if (
            actor.role === ROLES.SUPPORT &&
            String(supportId) !== String(actor.id)
        ) {
            throw new ForbiddenError(
                'Bạn chỉ có thể nhận hội thoại cho mình'
            );
        }

        const support = await User.exists({
            _id: supportId,

            role: ROLES.SUPPORT,

            status: 'ACTIVE',

            deletedAt: null
        });

        if (!support) {
            throw new BadRequestError(
                'Nhân viên hỗ trợ không hợp lệ'
            );
        }

        const filter = {
            _id: conversationId,

            status: {
                $in: ['WAITING', 'OPEN']
            }
        };

        if (actor.role === ROLES.SUPPORT) {
            filter.supportId = null;
        }

        const conversation =
            await Conversation.findOneAndUpdate(
                filter,
                {
                    $set: {
                        supportId,

                        status: 'OPEN'
                    }
                },
                {
                    new: true,
                    runValidators: true
                }
            )
                .lean()
                .exec();

        if (!conversation) {
            throw new ConflictError(
                'Hội thoại đã được nhân viên khác tiếp nhận hoặc đã đóng'
            );
        }

        return conversation;
    }

    // ==========================
    // SEND MESSAGE
    // ==========================

    async sendMessage(data, actor) {
        const conversationId = data.conversationId;

        if (!['TEXT', 'IMAGE'].includes(data.type)) {
            throw new BadRequestError(
                'Loại tin nhắn không hợp lệ'
            );
        }

        const content = String(
            data.content || ''
        ).trim();

        if (
            data.type === 'TEXT' &&
            (!content || content.length > 5000)
        ) {
            throw new BadRequestError(
                'Nội dung tin nhắn không hợp lệ'
            );
        }

        if (
            data.type === 'IMAGE' &&
            !/^\/uploads\/chat\/[a-f0-9-]{36}\.webp$/i
                .test(data.image || '')
        ) {
            throw new BadRequestError(
                'Hình ảnh tin nhắn không hợp lệ'
            );
        }

        try {

            const result = await mongoose.connection.transaction(
                async session => {

                    const conversation =
                        await this.getConversationDocument(
                            conversationId,
                            actor,
                            session
                        );

                    const existing = await Message.findOne({
                        conversationId,

                        senderId: actor.id,

                        clientMessageId:
                            data.clientMessageId
                    })
                        .session(session)
                        .lean()
                        .exec();

                    // Tin nhắn đã tồn tại, không tạo lại.
                    if (existing) {
                        return {
                            message: existing,
                            isNew: false
                        };
                    }

                    if (![
                        'WAITING',
                        'OPEN'
                    ].includes(conversation.status)) {
                        throw new ConflictError(
                            'Cuộc hội thoại đã đóng',
                            ERROR_CODES.CONVERSATION_CLOSED
                        );
                    }

                    if (data.replyTo) {

                        const original =
                            await Message.exists({
                                _id: data.replyTo,

                                conversationId,

                                deletedAt: null
                            }).session(session);

                        if (!original) {
                            throw new BadRequestError(
                                'Tin nhắn phản hồi không tồn tại'
                            );
                        }
                    }

                    const message = new Message({
                        conversationId,

                        senderId: actor.id,

                        clientMessageId:
                            data.clientMessageId,

                        type: data.type,

                        content,

                        attachments:
                            data.type === 'IMAGE'
                                ? [{
                                    url: data.image,

                                    mimeType: 'image/webp'
                                }]
                                : [],

                        replyTo: data.replyTo || null,

                        status: 'SENT'
                    });

                    await message.save({ session });

                    const unreadField =
                        actor.role === ROLES.CUSTOMER
                            ? 'supportUnreadCount'
                            : 'customerUnreadCount';

                    await Conversation.updateOne(
                        { _id: conversationId },
                        {
                            $set: {
                                lastMessage:
                                    data.type === 'IMAGE'
                                        ? '[Hình ảnh]'
                                        : content.slice(0, 500),

                                lastMessageAt:
                                    message.createdAt
                            },

                            $inc: {
                                [unreadField]: 1
                            }
                        },
                        { session }
                    );

                    return {
                        message: message.toObject(),
                        isNew: true
                    };
                }
            );

            // ==========================================
            // REALTIME PUBLISHING AFTER TRANSACTION COMMIT
            // ==========================================

            if (result.isNew) {

                await safePublish(
                    logger,
                    () => publishChatMessage(
                        conversationId,
                        result.message
                    )
                );
            }

            // Giữ nguyên cấu trúc response của Service.
            return result.message;


        } catch (error) {
            if (error.code === 11000) {
                await this.getConversationDocument(
                    conversationId,
                    actor
                );

                const existing = await Message.findOne({
                    conversationId,

                    senderId: actor.id,

                    clientMessageId:
                        data.clientMessageId
                })
                    .lean()
                    .exec();

                if (existing) {
                    return existing;
                }
            }

            throw error;
        }
    }

    // ==========================
    // GET MESSAGE HISTORY
    // ==========================

    async getMessages(
        conversationId,
        query = {},
        actor
    ) {
        await this.getConversationDocument(
            conversationId,
            actor
        );

        const limit = query.limit ?? 20;

        if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            throw new BadRequestError(
                'Giới hạn tin nhắn không hợp lệ'
            );
        }

        let cursorFilter = {};

        try {
            if (query.cursor) {
                cursorFilter = buildCursorFilter(
                    query.cursor
                );
            }

        } catch {
            throw new BadRequestError(
                'Cursor không hợp lệ'
            );
        }

        const messages = await Message.find({
            conversationId,

            deletedAt: null,

            ...cursorFilter
        })
            .sort({
                createdAt: -1,
                _id: -1
            })
            .limit(limit + 1)
            .lean()
            .exec();

        return buildCursorResult(
            messages,
            limit
        );
    }

    // ==========================
    // MARK MESSAGES READ
    // ==========================

    async markAsRead(conversationId, actor) {
        return mongoose.connection.transaction(
            async session => {
                const conversation =
                    await this.getConversationDocument(
                        conversationId,
                        actor,
                        session
                    );

                const unreadField =
                    actor.role === ROLES.CUSTOMER
                        ? 'customerUnreadCount'
                        : 'supportUnreadCount';

                // Serialize with sendMessage().
                await Conversation.updateOne(
                    { _id: conversationId },
                    {
                        $set: {
                            [unreadField]: 0
                        },

                        $inc: {
                            __v: 1
                        }
                    },
                    { session }
                );

                const senderFilter =
                    actor.role === ROLES.CUSTOMER
                        ? { $ne: conversation.customerId }
                        : conversation.customerId;

                const result = await Message.updateMany(
                    {
                        conversationId,

                        senderId: senderFilter,

                        status: {
                            $in: ['SENT', 'DELIVERED']
                        },

                        deletedAt: null
                    },
                    {
                        $set: {
                            status: 'READ',

                            readAt: new Date()
                        }
                    },
                    { session }
                );

                return {
                    conversationId:
                        String(conversationId),

                    modifiedCount:
                        result.modifiedCount
                };
            }
        );
    }

    // ==========================
    // CLOSE CONVERSATION
    // ==========================

    async closeConversation(conversationId, actor) {
        this.assertStaff(actor);

        const conversation =
            await Conversation.findOneAndUpdate(
                {
                    _id: conversationId,

                    ...this.getAccessFilter(actor),

                    status: {
                        $in: [
                            'WAITING',
                            'OPEN',
                            'RESOLVED'
                        ]
                    }
                },
                {
                    $set: {
                        status: 'CLOSED',

                        closedAt: new Date()
                    }
                },
                {
                    new: true,
                    runValidators: true
                }
            )
                .lean()
                .exec();

        if (!conversation) {
            throw new NotFoundError(
                'Không tìm thấy hội thoại đang hoạt động'
            );
        }

        return conversation;
    }

    // ==========================
    // CREATE SUPPORT TICKET
    // ==========================

    async createTicket(data, actor) {
        this.assertCustomer(actor);

        await this.validateCustomerOrder(
            data.orderId,
            actor.id
        );

        if (data.conversationId) {
            const conversation =
                await this.getConversationDocument(
                    data.conversationId,
                    actor
                );

            if (
                data.orderId &&
                conversation.orderId &&
                String(data.orderId) !==
                String(conversation.orderId)
            ) {
                throw new BadRequestError(
                    'Thông tin đơn hàng không khớp'
                );
            }
        }

        const ticket = new SupportTicket({
            ticketCode: generateTicketCode(),

            customerId: actor.id,

            orderId: data.orderId || null,

            conversationId:
                data.conversationId || null,

            subject: data.subject,

            description: data.description,

            category: data.category,

            priority: 'MEDIUM',

            status: 'OPEN'
        });

        await ticket.save();

        return ticket.toObject();
    }

    // ==========================
    // TICKET ACCESS FILTER
    // ==========================

    getTicketFilter(actor) {
        if (!actor) {
            throw new ForbiddenError();
        }

        if (actor.role === ROLES.CUSTOMER) {
            return {
                customerId: actor.id
            };
        }

        if (actor.role === ROLES.SUPPORT) {
            return {
                assignedTo: actor.id
            };
        }

        if (actor.role === ROLES.MANAGER) {
            return {};
        }

        throw new ForbiddenError();
    }

    // ==========================
    // GET SUPPORT TICKETS
    // ==========================

    async getTickets(query = {}, actor) {
        const filter = this.getTicketFilter(actor);

        if (query.status) {
            filter.status = query.status;
        }

        if (query.priority) {
            filter.priority = query.priority;
        }

        return this.paginate(
            SupportTicket,
            filter,
            query
        );
    }

    // ==========================
    // GET TICKET DETAIL
    // ==========================

    async getTicket(ticketId, actor) {
        const ticket = await SupportTicket.findOne({
            _id: ticketId,

            ...this.getTicketFilter(actor)
        })
            .lean()
            .exec();

        if (!ticket) {
            throw new NotFoundError(
                'Không tìm thấy yêu cầu hỗ trợ',
                ERROR_CODES.TICKET_NOT_FOUND
            );
        }

        return ticket;
    }

    // ==========================
    // ASSIGN SUPPORT TICKET
    // ==========================

    async assignTicket(ticketId, supportId, actor) {
        this.assertManager(actor);

        const support = await User.exists({
            _id: supportId,

            role: ROLES.SUPPORT,

            status: 'ACTIVE',

            deletedAt: null
        });

        if (!support) {
            throw new BadRequestError(
                'Nhân viên hỗ trợ không hợp lệ'
            );
        }

        const ticket =
            await SupportTicket.findOneAndUpdate(
                {
                    _id: ticketId,

                    status: {
                        $in: [
                            'OPEN',
                            'IN_PROGRESS',
                            'WAITING_CUSTOMER'
                        ]
                    }
                },
                {
                    $set: {
                        assignedTo: supportId,

                        status: 'IN_PROGRESS'
                    }
                },
                {
                    new: true,
                    runValidators: true
                }
            )
                .lean()
                .exec();

        if (!ticket) {
            throw new NotFoundError(
                'Không tìm thấy yêu cầu đang hoạt động'
            );
        }

        return ticket;
    }

    // ==========================
    // UPDATE SUPPORT TICKET
    // ==========================

    async updateTicket(ticketId, data, actor) {
        this.assertStaff(actor);

        const transitions = {
            OPEN: [
                'IN_PROGRESS',
                'CLOSED'
            ],

            IN_PROGRESS: [
                'WAITING_CUSTOMER',
                'RESOLVED'
            ],

            WAITING_CUSTOMER: [
                'IN_PROGRESS',
                'RESOLVED'
            ],

            RESOLVED: [
                'IN_PROGRESS',
                'CLOSED'
            ],

            CLOSED: []
        };

        return mongoose.connection.transaction(
            async session => {
                const ticket =
                    await SupportTicket.findOne({
                        _id: ticketId,

                        ...this.getTicketFilter(actor)
                    })
                        .session(session)
                        .exec();

                if (!ticket) {
                    throw new NotFoundError(
                        'Không tìm thấy yêu cầu hỗ trợ'
                    );
                }

                if (ticket.status === 'CLOSED') {
                    throw new ConflictError(
                        'Yêu cầu hỗ trợ đã đóng'
                    );
                }

                if (
                    data.status &&
                    data.status !== ticket.status
                ) {
                    if (!transitions[ticket.status]
                        ?.includes(data.status)) {
                        throw new ConflictError(
                            'Chuyển trạng thái không hợp lệ'
                        );
                    }

                    ticket.status = data.status;

                    if (data.status === 'RESOLVED') {
                        ticket.resolvedAt = new Date();
                    }

                    if (data.status === 'CLOSED') {
                        ticket.closedAt = new Date();
                    }

                    if (data.status === 'IN_PROGRESS') {
                        ticket.resolvedAt = null;
                    }
                }

                if (data.priority !== undefined) {
                    ticket.priority = data.priority;
                }

                if (data.resolution !== undefined) {
                    ticket.resolution = data.resolution;
                }

                if (
                    ticket.status === 'RESOLVED' &&
                    !ticket.resolution?.trim()
                ) {
                    throw new BadRequestError(
                        'Vui lòng nhập kết quả xử lý'
                    );
                }

                await ticket.save({ session });

                return ticket.toObject();
            }
        );
    }

}

module.exports = new ChatService();
