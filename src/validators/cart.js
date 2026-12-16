'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    quantitySchema,
    nonEmptyPatch
} = require('./common');

const addCartItemSchema = z.object({
    productId: objectIdSchema,

    variantId: objectIdSchema,

    quantity: quantitySchema
}).strict();

const updateCartItemSchema = nonEmptyPatch(
    z.object({
        quantity: quantitySchema,

        isSelected: z.boolean()
    }).strict()
);

const cartItemParamsSchema = z.object({
    variantId: objectIdSchema
}).strict();

const selectAllSchema = z.object({
    isSelected: z.boolean()
}).strict();

const applyVoucherSchema = z.object({
    code: z.string()
        .trim()
        .min(1)
        .max(50)
        .toUpperCase()
}).strict();

module.exports = {
    addCartItemSchema,
    updateCartItemSchema,
    cartItemParamsSchema,
    selectAllSchema,
    applyVoucherSchema
};