
'use strict';

const chatService = require('../services/chat');

const response = require('../utils/response');

const {
    SUCCESS_MESSAGES
} = require('../constants');

// ==========================
// CREATE CONVERSATION
// ==========================

async function createConversation(request, reply) {
    const result =
        await chatService.createConversation(
            request.body,
            request.user
        );

    return response.created(
        reply,
        result,
        'Tạo cuộc hội thoại thành công'
    );
}

// ==========================
// GET CONVERSATIONS
// ==========================

async function getConversations(request, reply) {
    const result =
        await chatService.getConversations(
            request.query,
            request.user
        );

    return response.paginated(
        reply,
        result.items,
        result.pagination
    );
}

// ==========================
// GET WAITING CONVERSATIONS
// ==========================

async function getWaitingConversations(
    request,
    reply
) {
    const result =
        await chatService.getWaitingConversations(
            request.query,
            request.user
        );

    return response.paginated(
        reply,
        result.items,
        result.pagination
    );
}

// ==========================
// GET CONVERSATION DETAIL
// ==========================

async function getConversation(request, reply) {
    const result =
        await chatService.getConversation(
            request.params.id,
            request.user
        );

    return response.success(reply, result);
}

// ==========================
// ASSIGN CONVERSATION
// ==========================

async function assignConversation(request, reply) {
    const result =
        await chatService.assignConversation(
            request.params.id,
            request.body.supportId,
            request.user
        );

    return response.success(
        reply,
        result,
        'Phân công hội thoại thành công'
    );
}

// ==========================
// SEND MESSAGE
// ==========================

async function sendMessage(request, reply) {
    const result = await chatService.sendMessage(
        {
            ...request.body,

            conversationId: request.params.id
        },
        request.user
    );

    return response.created(
        reply,
        result,
        SUCCESS_MESSAGES.MESSAGE_SENT
    );
}

// ==========================
// GET MESSAGES
// ==========================

async function getMessages(request, reply) {
    const result = await chatService.getMessages(
        request.params.id,
        request.query,
        request.user
    );

    return response.success(reply, result);
}

// ==========================
// MARK CONVERSATION AS READ
// ==========================

async function markAsRead(request, reply) {
    const result = await chatService.markAsRead(
        request.params.id,
        request.user
    );

    return response.success(
        reply,
        result,
        'Đã đánh dấu tin nhắn là đã đọc'
    );
}

// ==========================
// CLOSE CONVERSATION
// ==========================

async function closeConversation(request, reply) {
    const result =
        await chatService.closeConversation(
            request.params.id,
            request.user
        );

    return response.success(
        reply,
        result,
        'Đã đóng cuộc hội thoại'
    );
}

// ==========================
// CREATE SUPPORT TICKET
// ==========================

async function createTicket(request, reply) {
    const result = await chatService.createTicket(
        request.body,
        request.user
    );

    return response.created(
        reply,
        result,
        SUCCESS_MESSAGES.TICKET_CREATED
    );
}

// ==========================
// GET SUPPORT TICKETS
// ==========================

async function getTickets(request, reply) {
    const result = await chatService.getTickets(
        request.query,
        request.user
    );

    return response.paginated(
        reply,
        result.items,
        result.pagination
    );
}

// ==========================
// GET TICKET DETAIL
// ==========================

async function getTicket(request, reply) {
    const result = await chatService.getTicket(
        request.params.id,
        request.user
    );

    return response.success(reply, result);
}

// ==========================
// ASSIGN SUPPORT TICKET
// ==========================

async function assignTicket(request, reply) {
    const result = await chatService.assignTicket(
        request.params.id,
        request.body.supportId,
        request.user
    );

    return response.success(
        reply,
        result,
        'Phân công yêu cầu hỗ trợ thành công'
    );
}

// ==========================
// UPDATE SUPPORT TICKET
// ==========================

async function updateTicket(request, reply) {
    const result = await chatService.updateTicket(
        request.params.id,
        request.body,
        request.user
    );

    return response.success(
        reply,
        result,
        'Cập nhật yêu cầu hỗ trợ thành công'
    );
}

module.exports = {
    createConversation,
    getConversations,
    getWaitingConversations,
    getConversation,
    assignConversation,
    sendMessage,
    getMessages,
    markAsRead,
    closeConversation,
    createTicket,
    getTickets,
    getTicket,
    assignTicket,
    updateTicket
};
