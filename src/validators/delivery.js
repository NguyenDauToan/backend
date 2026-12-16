
'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    coordinatesSchema
} = require('./common');

// ==========================
// ESTIMATE SHIPPING
// ==========================

const estimateShippingSchema = z.object({
    addressId: objectIdSchema,

    storeId: objectIdSchema.optional()
}).strict();

// ==========================
// ORDER ID PARAMS
// ==========================

const orderIdParamsSchema = z.object({
    orderId: objectIdSchema
}).strict();

// ==========================
// UPDATE DELIVERY LOCATION
// ==========================

const updateLocationSchema = z.object({
    coordinates: coordinatesSchema
}).strict();

// ==========================
// COORDINATE QUERY NUMBER
// ==========================

function coordinateQuerySchema(min, max) {
    return z.string()
        .trim()
        .regex(/^-?\d+(\.\d+)?$/)
        .transform(Number)
        .pipe(
            z.number()
                .finite()
                .min(min)
                .max(max)
        );
}

// ==========================
// REVERSE GEOCODING
// ==========================

const reverseGeocodeQuerySchema = z.object({
    latitude: coordinateQuerySchema(-90, 90),

    longitude: coordinateQuerySchema(-180, 180)
}).strict();

module.exports = {
    estimateShippingSchema,
    orderIdParamsSchema,
    updateLocationSchema,
    reverseGeocodeQuerySchema
};
