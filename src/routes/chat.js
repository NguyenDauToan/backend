
'use strict';

const controller = require('../controllers/chat');

const validator = require('../validators/chat');

const {
    idParamsSchema,
    paginationSchema
} = require('../validators/common');

const {
    authenticate,
    customerOnly,
    staffOnly,
    managerOnly,
    requirePermission,
    requireAnyPermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function chatRoutes(app) {

    // =====================================
    // CONVERSATION ROUTES
    // =====================================

    // Khach hang tao cuoc tro chuyen
    app.post('/conversations', {
        config: {
            rateLimit: {
                max: 10,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.CHAT_CREATE),
            validate({
                body: validator.createConversationSchema
            })
        ]
    }, controller.createConversation);

    // Danh sach cuoc tro chuyen
    app.get('/conversations', {
        preHandler: [
            authenticate,
            requireAnyPermission(
                PERMISSIONS.CHAT_READ_OWN,
                PERMISSIONS.CHAT_SUPPORT
            ),
            validate({
                query: paginationSchema
            })
        ]
    }, controller.getConversations);

    // Cuoc tro chuyen dang cho CSKH
    app.get('/admin/conversations/waiting', {
        preHandler: [
            authenticate,
            staffOnly,
            requirePermission(PERMISSIONS.CHAT_SUPPORT),
            validate({
                query: paginationSchema
            })
        ]
    }, controller.getWaitingConversations);

    // Chi tiet cuoc tro chuyen
    app.get('/conversations/:id', {
        preHandler: [
            authenticate,
            requireAnyPermission(
                PERMISSIONS.CHAT_READ_OWN,
                PERMISSIONS.CHAT_SUPPORT
            ),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.getConversation);

    // Quan ly phan cong CSKH
    app.patch('/admin/conversations/:id/assign', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.CHAT_ASSIGN),
            validate({
                params: idParamsSchema,
                body: validator.assignSupportSchema
            })
        ]
    }, controller.assignConversation);


    // =====================================
    // MESSAGE ROUTES
    // =====================================

    // Lay lich su tin nhan
    app.get('/conversations/:id/messages', {
        preHandler: [
            authenticate,
            requireAnyPermission(
                PERMISSIONS.CHAT_READ_OWN,
                PERMISSIONS.CHAT_SUPPORT
            ),
            validate({
                params: idParamsSchema,
                query: validator.messageListQuerySchema
            })
        ]
    }, controller.getMessages);

    // Gui tin nhan
    app.post('/conversations/:id/messages', {
        config: {
            rateLimit: {
                max: 60,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            requirePermission(PERMISSIONS.CHAT_SEND),
            validate({
                params: idParamsSchema,
                body: validator.sendMessageBodySchema
            })
        ]
    }, controller.sendMessage);

    // Danh dau da doc
    app.patch('/conversations/:id/read', {
        preHandler: [
            authenticate,
            requireAnyPermission(
                PERMISSIONS.CHAT_READ_OWN,
                PERMISSIONS.CHAT_SUPPORT
            ),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.markAsRead);

    // Dong cuoc tro chuyen
    app.patch('/admin/conversations/:id/close', {
        preHandler: [
            authenticate,
            staffOnly,
            requirePermission(PERMISSIONS.CHAT_CLOSE),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.closeConversation);


    // =====================================
    // SUPPORT TICKET ROUTES
    // =====================================

    // Tao yeu cau ho tro
    app.post('/support-tickets', {
        config: {
            rateLimit: {
                max: 10,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.TICKET_CREATE),
            validate({
                body: validator.createTicketSchema
            })
        ]
    }, controller.createTicket);

    // Danh sach yeu cau ho tro
    app.get('/support-tickets', {
        preHandler: [
            authenticate,
            requireAnyPermission(
                PERMISSIONS.TICKET_READ_OWN,
                PERMISSIONS.TICKET_READ_ALL
            ),
            validate({
                query: validator.ticketListQuerySchema
            })
        ]
    }, controller.getTickets);

    // Chi tiet yeu cau ho tro
    app.get('/support-tickets/:id', {
        preHandler: [
            authenticate,
            requireAnyPermission(
                PERMISSIONS.TICKET_READ_OWN,
                PERMISSIONS.TICKET_READ_ALL
            ),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.getTicket);

    // Phan cong nhan vien ho tro
    app.patch('/admin/support-tickets/:id/assign', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.TICKET_ASSIGN),
            validate({
                params: idParamsSchema,
                body: validator.assignSupportSchema
            })
        ]
    }, controller.assignTicket);

    // Cap nhat yeu cau ho tro
    app.patch('/admin/support-tickets/:id', {
        preHandler: [
            authenticate,
            staffOnly,
            requirePermission(PERMISSIONS.TICKET_UPDATE),
            validate({
                params: idParamsSchema,
                body: validator.updateTicketSchema
            })
        ]
    }, controller.updateTicket);

}

module.exports = chatRoutes;
