'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    imageSchema,
    paginationSchema,
    nonEmptyPatch
} = require('./common');

const {
    REVIEW_STATUS
} = require('../constants');

const reviewContentSchema = z.object({
    rating: z.number()
        .int()
        .min(1)
        .max(5),

    comment: z.string()
        .trim()
        .max(2000)
        .optional(),

    images: z.array(imageSchema)
        .max(5)
        .optional()
}).strict();

const createReviewSchema = reviewContentSchema.extend({
    productId: objectIdSchema,

    orderId: objectIdSchema
});

const updateReviewSchema = nonEmptyPatch(
    reviewContentSchema
);

const replyReviewSchema = z.object({
    content: z.string()
        .trim()
        .min(1)
        .max(2000)
}).strict();

const moderateReviewSchema = z.object({
    status: z.enum(
        Object.values(REVIEW_STATUS)
    )
}).strict();

const reviewQuerySchema = paginationSchema.extend({
    rating: z.enum([
        '1', '2', '3', '4', '5'
    ]).transform(Number).optional()
}).strict();

module.exports = {
    createReviewSchema,
    updateReviewSchema,
    replyReviewSchema,
    moderateReviewSchema,
    reviewQuerySchema
};