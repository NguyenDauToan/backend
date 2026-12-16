
'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    dateSchema,
    queryInteger
} = require('./common');

// ==========================
// DATE RANGE
// ==========================

const dashboardBaseSchema = z.object({
    fromDate: dateSchema.optional(),

    toDate: dateSchema.optional(),

    storeId: objectIdSchema.optional()
}).strict();

function validateDateRange(schema) {
    return schema.superRefine((data, ctx) => {
        if (
            data.fromDate &&
            data.toDate
        ) {
            const duration =
                data.toDate.getTime() -
                data.fromDate.getTime();

            const maxDuration =
                366 * 24 * 60 * 60 * 1000;

            if (duration <= 0) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,

                    path: ['toDate'],

                    message:
                        'Ngày kết thúc phải sau ngày bắt đầu'
                });
            }

            if (duration > maxDuration) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,

                    path: ['toDate'],

                    message:
                        'Khoảng thời gian tối đa là 366 ngày'
                });
            }
        }
    });
}

// ==========================
// OVERVIEW
// ==========================

const overviewQuerySchema =
    validateDateRange(dashboardBaseSchema);

// ==========================
// REVENUE
// ==========================

const revenueQuerySchema =
    validateDateRange(
        dashboardBaseSchema.extend({
            groupBy: z.enum([
                'day',
                'month'
            ]).default('day')
        })
    );

// ==========================
// TOP PRODUCTS
// ==========================

const topProductsQuerySchema =
    validateDateRange(
        dashboardBaseSchema.extend({
            limit: queryInteger(1, 50, 10)
        })
    );

// ==========================
// LOW STOCK
// ==========================

const lowStockQuerySchema = z.object({
    storeId: objectIdSchema.optional(),

    limit: queryInteger(1, 50, 20)
}).strict();

// ==========================
// CUSTOMER STATISTICS
// ==========================

const customerStatisticsQuerySchema =
    validateDateRange(
        dashboardBaseSchema.omit({
            storeId: true
        })
    );

module.exports = {
    overviewQuerySchema,
    revenueQuerySchema,
    topProductsQuerySchema,
    lowStockQuerySchema,
    customerStatisticsQuerySchema
};
