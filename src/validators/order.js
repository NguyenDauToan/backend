'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    paginationSchema,
    dateSchema
} = require('./common');

const {
    PAYMENT_METHODS,
    ORDER_STATUS,
    ORDER_PAYMENT_STATUS
} = require('../constants');

const createOrderSchema = z.object({
    addressId: objectIdSchema,

    storeId: objectIdSchema.optional(),

    paymentMethod: z.enum([
        'COD',
        'BANK_TRANSFER'
    ]),

    voucherCode: z.string()
        .trim()
        .min(1)
        .max(50)
        .toUpperCase()
        .optional(),

    customerNote: z.string()
        .trim()
        .max(1000)
        .optional()
}).strict();

const checkoutPreviewSchema = createOrderSchema.pick({
    addressId: true,
    storeId: true,
    voucherCode: true
});

const cancelOrderSchema = z.object({
    reason: z.string()
        .trim()
        .min(3)
        .max(500)
}).strict();

const updateOrderStatusSchema = z.object({
    status: z.enum(
        Object.values(ORDER_STATUS)
    ),

    reason: z.string()
        .trim()
        .max(500)
        .optional()
}).strict();

const orderListQuerySchema = paginationSchema.extend({
    status: z.enum(
        Object.values(ORDER_STATUS)
    ).optional(),

    paymentStatus: z.enum(
        Object.values(ORDER_PAYMENT_STATUS)
    ).optional(),

    search: z.string()
        .trim()
        .max(100)
        .optional(),

    fromDate: dateSchema.optional(),

    toDate: dateSchema.optional(),

    sortBy: z.enum([
        'createdAt',
        'totalAmount'
    ]).default('createdAt')
}).strict().refine(
    data =>
        !data.fromDate ||
        !data.toDate ||
        data.fromDate <= data.toDate,
    {
        path: ['toDate'],
        message: 'Khoảng thời gian không hợp lệ'
    }
);

const idempotencyKeySchema = z.string()
    .min(16)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/);


const confirmReturnedGoodsSchema = z.object({

    goodsReceived: z.literal(true),

    reason: z.string()
        .trim()
        .min(1)
        .max(500)
        .optional()

}).strict();


module.exports = {
    createOrderSchema,
    checkoutPreviewSchema,
    cancelOrderSchema,
    updateOrderStatusSchema,
    orderListQuerySchema,
    idempotencyKeySchema,
    confirmReturnedGoodsSchema
};