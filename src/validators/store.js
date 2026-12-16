'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    emailSchema,
    phoneSchema,
    coordinatesSchema,
    nonEmptyPatch
} = require('./common');

const timeSchema = z.string()
    .regex(
        /^([01]\d|2[0-3]):[0-5]\d$/,
        'Thời gian phải có định dạng HH:mm'
    );

const storeSchema = z.object({
    name: z.string()
        .trim()
        .min(2)
        .max(150),

    phone: phoneSchema.optional(),

    email: emailSchema.optional(),

    address: z.string()
        .trim()
        .min(3)
        .max(500),

    googlePlaceId: z.string()
        .max(300)
        .optional(),

    coordinates: coordinatesSchema,

    managerId: objectIdSchema.optional(),

    openingTime: timeSchema.optional(),

    closingTime: timeSchema.optional(),

    deliveryRadiusKm: z.number()
        .positive()
        .max(100)
        .optional(),

    isActive: z.boolean().optional()
}).strict();

const createStoreSchema = storeSchema;

const updateStoreSchema = nonEmptyPatch(
    storeSchema
);

const nearestStoresQuerySchema = z.object({
    latitude: z.string()
        .min(1)
        .transform(Number)
        .pipe(z.number().min(-90).max(90)),

    longitude: z.string()
        .min(1)
        .transform(Number)
        .pipe(z.number().min(-180).max(180)),

    radiusKm: z.string()
        .min(1)
        .transform(Number)
        .pipe(z.number().positive().max(30))
        .optional()
        .transform(value => value ?? 10)
}).strict();

module.exports = {
    createStoreSchema,
    updateStoreSchema,
    nearestStoresQuerySchema
};