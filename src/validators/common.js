'use strict';

const { z } = require('zod');

const {
    isValidPhone,
    normalizePhone
} = require('../utils/phone');

const objectIdSchema = z.string()
    .regex(
        /^[a-fA-F0-9]{24}$/,
        'ID không hợp lệ'
    );

const emailSchema = z.string()
    .trim()
    .email('Email không hợp lệ')
    .max(254)
    .toLowerCase();

const phoneSchema = z.string()
    .max(30)
    .refine(
        isValidPhone,
        'Số điện thoại không hợp lệ'
    )
    .transform(normalizePhone);

const passwordSchema = z.string()
    .min(8, 'Mật khẩu tối thiểu 8 ký tự')
    .max(128)
    .refine(
        value => Buffer.byteLength(value, 'utf8') <= 512,
        'Mật khẩu quá dài'
    );

const moneySchema = z.number()
    .int('Số tiền phải là số nguyên')
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER);

const quantitySchema = z.number()
    .int()
    .min(1)
    .max(999);

const latitudeSchema = z.number()
    .min(-90)
    .max(90);

const longitudeSchema = z.number()
    .min(-180)
    .max(180);

const coordinatesSchema = z.object({
    latitude: latitudeSchema,
    longitude: longitudeSchema
}).strict();

const dateSchema = z.string()
    .datetime({ offset: true })
    .transform(value => new Date(value));

const booleanQuerySchema = z.enum([
    'true',
    'false'
]).transform(value => value === 'true');

function queryInteger(min, max, defaultValue) {
    return z.string()
        .regex(/^\d+$/)
        .transform(Number)
        .pipe(
            z.number()
                .int()
                .min(min)
                .max(max)
        )
        .optional()
        .transform(value => value ?? defaultValue);
}

const paginationSchema = z.object({
    page: queryInteger(1, 10001, 1),

    limit: queryInteger(1, 100, 20),

    sortOrder: z.enum([
        'asc',
        'desc'
    ]).default('desc')
});

const idParamsSchema = z.object({
    id: objectIdSchema
}).strict();

const imageSchema = z.string()
    .max(2048)
    .regex(
        /^\/uploads\/(?:products|categories|avatars|reviews|chat|delivery)\/[a-f0-9-]{36}\.webp$/,
        'Đường dẫn ảnh không hợp lệ'
    );

function nonEmptyPatch(schema) {
    return schema.partial().refine(
        data => Object.keys(data).length > 0,
        'Không có dữ liệu cần cập nhật'
    );
}

const slugParamsSchema = z.object({
    slug: z.string()
        .trim()
        .min(1)
        .max(150)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
}).strict();

const limitQuerySchema = z.object({
    limit: queryInteger(1, 50, 10)
}).strict();

const variantParamsSchema = z.object({
    id: objectIdSchema,

    variantId: objectIdSchema
}).strict();

module.exports = {
    objectIdSchema,
    emailSchema,
    phoneSchema,
    passwordSchema,
    moneySchema,
    quantitySchema,
    latitudeSchema,
    longitudeSchema,
    coordinatesSchema,
    dateSchema,
    booleanQuerySchema,
    queryInteger,
    paginationSchema,
    idParamsSchema,
    imageSchema,
    nonEmptyPatch,
    slugParamsSchema,
    limitQuerySchema,
    variantParamsSchema,
};