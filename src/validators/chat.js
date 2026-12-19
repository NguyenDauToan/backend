'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    imageSchema,
    paginationSchema,
    queryInteger
} = require('./common');

const {
    TICKET_CATEGORY,
    TICKET_PRIORITY,
    TICKET_STATUS
} = require('../constants');

const createConversationSchema = z.object({
    orderId: objectIdSchema.optional(),

    subject: z.string()
        .trim()
        .min(2)
        .max(200)
}).strict();

const sendMessageSchema = z.object({
    conversationId: objectIdSchema,

    clientMessageId: z.string()
        .min(1)
        .max(100),

    type: z.enum([
        'TEXT',
        'IMAGE'
    ]).default('TEXT'),

    content: z.string()
        .trim()
        .max(5000)
        .optional(),

    image: imageSchema.optional(),

    replyTo: objectIdSchema.optional()
}).strict().superRefine((data, ctx) => {
    if (
        data.type === 'TEXT' &&
        (!data.content || data.image)
    ) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['content'],
            message: 'Nội dung tin nhắn không hợp lệ'
        });
    }

    if (
        data.type === 'IMAGE' &&
        !data.image
    ) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['image'],
            message: 'Vui lòng chọn hình ảnh'
        });
    }
});

const messageListQuerySchema = z.object({
    cursor: z.string()
        .max(512)
        .regex(/^[A-Za-z0-9_-]+$/)
        .optional(),

    limit: queryInteger(1, 100, 20)
}).strict();

const createTicketSchema = z.object({
    orderId: objectIdSchema.optional(),

    conversationId: objectIdSchema.optional(),

    subject: z.string()
        .trim()
        .min(3)
        .max(200),

    description: z.string()
        .trim()
        .min(3)
        .max(5000),

    category: z.enum(
        Object.values(TICKET_CATEGORY)
    )
}).strict();

const updateTicketSchema = z.object({
    status: z.enum(
        Object.values(TICKET_STATUS)
    ).optional(),

    priority: z.enum(
        Object.values(TICKET_PRIORITY)
    ).optional(),

    resolution: z.string()
        .trim()
        .max(5000)
        .optional()
}).strict().refine(
    data => Object.keys(data).length > 0,
    'Không có dữ liệu cần cập nhật'
);

const assignSupportSchema = z.object({
    supportId: objectIdSchema
}).strict();

const ticketListQuerySchema = paginationSchema.extend({
    status: z.enum(
        Object.values(TICKET_STATUS)
    ).optional(),

    priority: z.enum(
        Object.values(TICKET_PRIORITY)
    ).optional()
}).strict();


const sendMessageBodySchema = z.preprocess(

    (data) => {

        if (
            !data ||
            typeof data !== 'object' ||
            Array.isArray(data)
        ) {
            return data;
        }

        return {
            ...data,
            conversationId: '000000000000000000000001'
        };
    },

    sendMessageSchema

).transform((data) => {

    const {
        conversationId,
        ...body
    } = data;

    return body;
});


module.exports = {
    createConversationSchema,
    sendMessageSchema,
    messageListQuerySchema,
    createTicketSchema,
    updateTicketSchema,
    assignSupportSchema,
    ticketListQuerySchema,
    sendMessageBodySchema
};