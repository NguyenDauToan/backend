'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    moneySchema,
    dateSchema,
    nonEmptyPatch
} = require('./common');

const voucherCodeSchema = z.string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .toUpperCase();

const voucherSchema = z.object({
    code: voucherCodeSchema,

    name: z.string()
        .trim()
        .min(2)
        .max(150),

    description: z.string()
        .max(1000)
        .optional(),

    discountType: z.enum([
        'PERCENTAGE',
        'FIXED_AMOUNT',
        'FREE_SHIPPING'
    ]),

    discountValue: moneySchema,

    maxDiscountAmount: moneySchema.optional(),

    minOrderAmount: moneySchema.optional(),

    usageLimit: z.number()
        .int()
        .positive()
        .max(1000000)
        .optional(),

    usageLimitPerUser: z.number()
        .int()
        .positive()
        .max(1000)
        .optional(),

    applicableProducts: z.array(
        objectIdSchema
    ).max(500).optional(),

    applicableCategories: z.array(
        objectIdSchema
    ).max(100).optional(),

    startAt: dateSchema,

    endAt: dateSchema,

    isActive: z.boolean().optional()
}).strict();

const createVoucherSchema = voucherSchema.superRefine(
    (data, ctx) => {
        if (data.endAt <= data.startAt) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['endAt'],
                message: 'Ngày kết thúc phải sau ngày bắt đầu'
            });
        }

        if (
            data.discountType === 'PERCENTAGE' &&
            (
                data.discountValue <= 0 ||
                data.discountValue > 100
            )
        ) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['discountValue'],
                message: 'Phần trăm giảm giá phải từ 1 đến 100'
            });
        }

        if (
            data.discountType === 'FIXED_AMOUNT' &&
            data.discountValue <= 0
        ) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['discountValue'],
                message: 'Số tiền giảm phải lớn hơn 0'
            });
        }
    }
);

const updateVoucherSchema = nonEmptyPatch(
    voucherSchema.omit({
        code: true
    })
);

const checkVoucherSchema = z.object({
    code: voucherCodeSchema
}).strict();

module.exports = {
    createVoucherSchema,
    updateVoucherSchema,
    checkVoucherSchema
};