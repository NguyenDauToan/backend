'use strict';

const { z } = require('zod');

const {
    phoneSchema,
    coordinatesSchema,
    nonEmptyPatch
} = require('./common');

const addressSchema = z.object({
    recipientName: z.string()
        .trim()
        .min(2)
        .max(100),

    phone: phoneSchema,

    province: z.string()
        .trim()
        .min(1)
        .max(100),

    district: z.string()
        .trim()
        .max(100)
        .optional(),

    ward: z.string()
        .trim()
        .min(1)
        .max(100),

    addressDetail: z.string()
        .trim()
        .min(3)
        .max(500),

    formattedAddress: z.string()
        .trim()
        .max(1000)
        .optional(),

    googlePlaceId: z.string()
        .max(300)
        .optional(),

    coordinates: coordinatesSchema,

    label: z.enum([
        'HOME',
        'WORK',
        'OTHER'
    ]).optional(),

    isDefault: z.boolean().optional()
}).strict();

const createAddressSchema = addressSchema;

const updateAddressSchema = nonEmptyPatch(
    addressSchema
);

const autocompleteQuerySchema = z.object({
    input: z.string()
        .trim()
        .min(2)
        .max(200),

    sessionToken: z.string()
        .max(100)
        .optional()
}).strict();

const placeDetailsQuerySchema = z.object({
    placeId: z.string()
        .min(1)
        .max(300),

    sessionToken: z.string()
        .max(100)
        .optional()
}).strict();

module.exports = {
    createAddressSchema,
    updateAddressSchema,
    autocompleteQuerySchema,
    placeDetailsQuerySchema
};