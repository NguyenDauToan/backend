'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    moneySchema,
    dateSchema,
    queryInteger
} = require('./common');

const {
    DELIVERY_STATUS
} = require('../constants');

// ==========================================
// PAGINATION
// ==========================================

const paginationFields = {

    page: queryInteger(
        1,
        10001,
        1
    ),

    limit: queryInteger(
        1,
        100,
        20
    )
};

const paginationQuerySchema =
    z.object(paginationFields)
        .strict();

// ==========================================
// DELIVERY ID
// ==========================================

const deliveryIdParamsSchema = z.object({

    deliveryId: objectIdSchema

}).strict();

// ==========================================
// EMPTY BODY
// ==========================================

const emptyBodySchema =
    z.object({}).strict();

// ==========================================
// UPDATE PRESENCE
// ==========================================

const updatePresenceSchema = z.object({

    isOnline: z.boolean(),

    isAvailable: z.boolean()

}).strict().refine(

    data =>
        data.isOnline ||
        !data.isAvailable,

    {
        path: ['isAvailable'],

        message:
            'Shipper offline không thể bật nhận đơn'
    }
);

// ==========================================
// COMPLETE DELIVERY
// ==========================================

const completeDeliverySchema = z.object({

    recipientName: z.string()
        .trim()
        .min(1)
        .max(100)
        .optional(),

    deliveryNote: z.string()
        .trim()
        .max(1000)
        .optional(),

    codCollectedAmount:
        moneySchema.optional()

}).strict();

// ==========================================
// FAIL DELIVERY
// ==========================================

const failDeliverySchema = z.object({

    failureReason: z.string()
        .trim()
        .min(1)
        .max(1000)

}).strict();

// ==========================================
// DATE RANGE
// ==========================================

const dateRangeFields = {

    from: dateSchema.optional(),

    to: dateSchema.optional()
};

function validDateRange(data) {

    if (!data.from || !data.to) {

        return true;
    }

    return data.from.getTime() <
        data.to.getTime();
}

// ==========================================
// DELIVERY HISTORY
// ==========================================

const deliveryHistoryQuerySchema = z.object({

    ...paginationFields,

    ...dateRangeFields,

    status: z.enum([

        DELIVERY_STATUS.DELIVERED,

        DELIVERY_STATUS.FAILED,

        DELIVERY_STATUS.CANCELLED

    ]).optional()

}).strict().refine(

    validDateRange,

    {
        path: ['to'],

        message:
            'Thời gian kết thúc phải sau thời gian bắt đầu'
    }
);

// ==========================================
// DELIVERY STATISTICS
// ==========================================

const statisticsQuerySchema = z.object({

    ...dateRangeFields

}).strict().refine(

    validDateRange,

    {
        path: ['to'],

        message:
            'Thời gian kết thúc phải sau thời gian bắt đầu'
    }
);

// ==========================================
// EXPORTS
// ==========================================

module.exports = {

    paginationQuerySchema,

    deliveryIdParamsSchema,

    emptyBodySchema,

    updatePresenceSchema,

    completeDeliverySchema,

    failDeliverySchema,

    deliveryHistoryQuerySchema,

    statisticsQuerySchema
};