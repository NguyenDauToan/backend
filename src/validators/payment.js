
'use strict';

const { z } = require('zod');

const {
    objectIdSchema
} = require('./common');

// =====================================
// ORDER ID
// =====================================

const orderIdParamsSchema = z.object({

    orderId: objectIdSchema

}).strict();

// =====================================
// CONFIRM PAYMENT
// =====================================

const confirmPaymentSchema = z.object({

    amount: z.number()
        .int()
        .nonnegative()
        .max(Number.MAX_SAFE_INTEGER),

    transactionId: z.string()
        .trim()
        .min(1)
        .max(200)
        .optional()

}).strict();

// =====================================
// RECORD REFUND
// =====================================

const recordRefundSchema = z.object({

    amount: z.number()
        .int()
        .positive()
        .max(Number.MAX_SAFE_INTEGER),

    transactionId: z.string()
        .trim()
        .min(1)
        .max(200)

}).strict();

module.exports = {
    orderIdParamsSchema,
    confirmPaymentSchema,
    recordRefundSchema
};
