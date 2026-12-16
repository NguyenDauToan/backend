
'use strict';

const { z } = require('zod');

const controller = require('../controllers/product');

const validator = require('../validators/product');

const {
    idParamsSchema,
    slugParamsSchema,
    limitQuerySchema,
    variantParamsSchema
} = require('../validators/common');

const {
    authenticate,
    requirePermission,
    validate,
    searchRateLimit
} = require('../middleware');

const {
    PERMISSIONS,
    PRODUCT_STATUS
} = require('../constants');

// ==========================
// ADMIN PRODUCT QUERY
// ==========================

const adminProductQuerySchema = z.object({
    status: z.enum(
        Object.values(PRODUCT_STATUS)
    ).optional()
}).passthrough().transform((data, ctx) => {
    const { status, ...query } = data;

    const result =
        validator.productListQuerySchema.safeParse(query);

    if (!result.success) {
        for (const issue of result.error.issues) {
            ctx.addIssue(issue);
        }

        return z.NEVER;
    }

    return {
        ...result.data,
        status
    };
});

async function productRoutes(app) {

    // ==========================
    // PUBLIC PRODUCT LIST
    // ==========================

    app.get('/products', {
        config: {
            rateLimit: searchRateLimit
        },

        preHandler: [
            validate({
                query:
                    validator.productListQuerySchema
            })
        ]
    }, controller.getProducts);

    // ==========================
    // FEATURED PRODUCTS
    // ==========================

    app.get('/products/featured', {
        preHandler: [
            validate({
                query: limitQuerySchema
            })
        ]
    }, controller.getFeaturedProducts);

    // ==========================
    // BEST SELLING PRODUCTS
    // ==========================

    app.get('/products/best-selling', {
        preHandler: [
            validate({
                query: limitQuerySchema
            })
        ]
    }, controller.getBestSellingProducts);

    // ==========================
    // PRODUCT BY SLUG
    // ==========================

    app.get('/products/slug/:slug', {
        preHandler: [
            validate({
                params: slugParamsSchema
            })
        ]
    }, controller.getProductBySlug);

    // ==========================
    // RELATED PRODUCTS
    // ==========================

    app.get('/products/:id/related', {
        preHandler: [
            validate({
                params: idParamsSchema,

                query: limitQuerySchema
            })
        ]
    }, controller.getRelatedProducts);

    // ==========================
    // PRODUCT DETAIL
    // ==========================

    app.get('/products/:id', {
        preHandler: [
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.getProductById);

    // ==========================
    // ADMIN PRODUCT LIST
    // ==========================

    app.get('/admin/products', {
        preHandler: [
            authenticate,

            requirePermission(
                PERMISSIONS.PRODUCT_UPDATE
            ),

            validate({
                query: adminProductQuerySchema
            })
        ]
    }, controller.getAdminProducts);

    // ==========================
    // CREATE PRODUCT
    // ==========================

    app.post('/admin/products', {
        preHandler: [
            authenticate,

            requirePermission(
                PERMISSIONS.PRODUCT_CREATE
            ),

            validate({
                body: validator.createProductSchema
            })
        ]
    }, controller.createProduct);

    // ==========================
    // UPDATE PRODUCT
    // ==========================

    app.patch('/admin/products/:id', {
        preHandler: [
            authenticate,

            requirePermission(
                PERMISSIONS.PRODUCT_UPDATE
            ),

            validate({
                params: idParamsSchema,

                body: validator.updateProductSchema
            })
        ]
    }, controller.updateProduct);

    // ==========================
    // DELETE PRODUCT
    // ==========================

    app.delete('/admin/products/:id', {
        preHandler: [
            authenticate,

            requirePermission(
                PERMISSIONS.PRODUCT_DELETE
            ),

            validate({
                params: idParamsSchema
            })
        ]
    }, controller.deleteProduct);

    // ==========================
    // CREATE PRODUCT VARIANT
    // ==========================

    app.post('/admin/products/:id/variants', {
        preHandler: [
            authenticate,

            requirePermission(
                PERMISSIONS.PRODUCT_UPDATE
            ),

            validate({
                params: idParamsSchema,

                body: validator.createVariantSchema
            })
        ]
    }, controller.createVariant);

    // ==========================
    // UPDATE PRODUCT VARIANT
    // ==========================

    app.patch(
        '/admin/products/:id/variants/:variantId',
        {
            preHandler: [
                authenticate,

                requirePermission(
                    PERMISSIONS.PRODUCT_UPDATE
                ),

                validate({
                    params: variantParamsSchema,

                    body:
                        validator.updateVariantSchema
                })
            ]
        },
        controller.updateVariant
    );
}

module.exports = productRoutes;
