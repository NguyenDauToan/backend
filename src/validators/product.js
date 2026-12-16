'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    moneySchema,
    imageSchema,
    paginationSchema,
    booleanQuerySchema,
    nonEmptyPatch
} = require('./common');

const {
    PRODUCT_STATUS
} = require('../constants');

const categorySchema = z.object({
    name: z.string()
        .trim()
        .min(2)
        .max(150),

    description: z.string()
        .trim()
        .max(2000)
        .optional(),

    image: imageSchema.optional(),

    parentId: objectIdSchema
        .nullable()
        .optional(),

    sortOrder: z.number()
        .int()
        .min(0)
        .max(10000)
        .optional(),

    isActive: z.boolean().optional()
}).strict();

const createCategorySchema = categorySchema;

const updateCategorySchema = nonEmptyPatch(
    categorySchema
);

const variantSchema = z.object({
    sku: z.string()
        .trim()
        .min(2)
        .max(100)
        .toUpperCase(),

    name: z.string()
        .trim()
        .min(1)
        .max(150),

    attributes: z.record(
        z.string().min(1).max(50),
        z.string().max(200)
    ).optional(),

    price: moneySchema,

    originalPrice: moneySchema.optional(),

    costPrice: moneySchema.optional(),

    image: imageSchema.optional(),

    barcode: z.string()
        .max(100)
        .optional(),

    weight: z.number()
        .nonnegative()
        .max(100000)
        .optional(),

    isDefault: z.boolean().optional(),

    isActive: z.boolean().optional()
}).strict();

const productSchema = z.object({
    name: z.string()
        .trim()
        .min(2)
        .max(200),

    categoryId: objectIdSchema,

    description: z.string()
        .max(20000)
        .optional(),

    shortDescription: z.string()
        .max(500)
        .optional(),

    thumbnail: imageSchema.optional(),

    images: z.array(imageSchema)
        .max(10)
        .optional(),

    price: moneySchema,

    originalPrice: moneySchema.optional(),

    brand: z.string()
        .trim()
        .max(100)
        .optional(),

    tags: z.array(
        z.string().trim().max(50)
    ).max(20).optional(),

    specifications: z.record(
        z.string().min(1).max(100),
        z.string().max(500)
    ).optional(),

    hasVariants: z.boolean().default(false),

    isFeatured: z.boolean().optional(),

    status: z.enum(
        Object.values(PRODUCT_STATUS)
    ).optional()
}).strict();

const createProductSchema = productSchema.extend({
    variants: z.array(variantSchema)
        .min(1)
        .max(50)
}).superRefine((data, ctx) => {
    if (
        data.originalPrice !== undefined &&
        data.originalPrice < data.price
    ) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['originalPrice'],
            message: 'Giá gốc không được thấp hơn giá bán'
        });
    }

    if (!data.hasVariants && data.variants.length !== 1) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['variants'],
            message: 'Sản phẩm thường chỉ có một biến thể'
        });
    }

    const skus = data.variants.map(item => item.sku);

    if (new Set(skus).size !== skus.length) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['variants'],
            message: 'SKU không được trùng nhau'
        });
    }

    const defaults = data.variants.filter(
        item => item.isDefault
    );

    if (defaults.length > 1) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['variants'],
            message: 'Chỉ được có một biến thể mặc định'
        });
    }

    data.variants.forEach((item, index) => {
        if (
            item.originalPrice !== undefined &&
            item.originalPrice < item.price
        ) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['variants', index, 'originalPrice'],
                message: 'Giá gốc không hợp lệ'
            });
        }
    });
});

const updateProductSchema = nonEmptyPatch(
    productSchema.omit({
        hasVariants: true
    })
);

const createVariantSchema = variantSchema.refine(
    data => data.originalPrice === undefined ||
        data.originalPrice >= data.price,
    {
        path: ['originalPrice'],
        message: 'Giá gốc không hợp lệ'
    }
);

const updateVariantSchema = nonEmptyPatch(
    variantSchema
);

const queryMoneySchema = z.string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(moneySchema);

const productListQuerySchema = paginationSchema.extend({
    search: z.string()
        .trim()
        .max(100)
        .optional(),

    categoryId: objectIdSchema.optional(),

    minPrice: queryMoneySchema.optional(),

    maxPrice: queryMoneySchema.optional(),

    isFeatured: booleanQuerySchema.optional(),

    sortBy: z.enum([
        'createdAt',
        'price',
        'soldCount',
        'averageRating',
        'name'
    ]).default('createdAt')
}).strict().refine(
    data =>
        data.minPrice === undefined ||
        data.maxPrice === undefined ||
        data.minPrice <= data.maxPrice,
    {
        path: ['maxPrice'],
        message: 'Khoảng giá không hợp lệ'
    }
);

module.exports = {
    createCategorySchema,
    updateCategorySchema,
    createProductSchema,
    updateProductSchema,
    createVariantSchema,
    updateVariantSchema,
    productListQuerySchema
};