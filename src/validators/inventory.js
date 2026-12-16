'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    paginationSchema
} = require('./common');

const stockMovementSchema = z.object({
    storeId: objectIdSchema,

    variantId: objectIdSchema,

    quantity: z.number()
        .int()
        .positive()
        .max(1000000),

    note: z.string()
        .trim()
        .max(500)
        .optional()
}).strict();

const importStockSchema = stockMovementSchema;

const exportStockSchema = stockMovementSchema;

const adjustStockSchema = z.object({
    storeId: objectIdSchema,

    variantId: objectIdSchema,

    newQuantity: z.number()
        .int()
        .nonnegative()
        .max(1000000),

    note: z.string()
        .trim()
        .min(3)
        .max(500)
}).strict();

const updateStockThresholdSchema = z.object({
    lowStockThreshold: z.number()
        .int()
        .nonnegative()
        .max(100000)
}).strict();

const inventoryQuerySchema = paginationSchema.extend({
    storeId: objectIdSchema.optional(),

    productId: objectIdSchema.optional(),

    variantId: objectIdSchema.optional(),

    lowStock: z.enum([
        'true',
        'false'
    ]).transform(
        value => value === 'true'
    ).optional()
}).strict();

module.exports = {
    importStockSchema,
    exportStockSchema,
    adjustStockSchema,
    updateStockThresholdSchema,
    inventoryQuerySchema
};