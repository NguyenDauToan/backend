
'use strict';

const controller = require(
    '../controllers/category'
);

const validator = require('../validators/product');

const {
    idParamsSchema,
    slugParamsSchema,
    paginationSchema,
    booleanQuerySchema
} = require('../validators/common');

const { z } = require('zod');

const {
    authenticate,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

// ==========================
// ADMIN CATEGORY QUERY
// ==========================

const categoryQuerySchema =
    paginationSchema.extend({
        search: z.string()
            .trim()
            .max(100)
            .optional(),

        isActive: booleanQuerySchema.optional()
    }).strict();

async function categoryRoutes(app) {

    // ==========================
    // PUBLIC CATEGORY TREE
    // ==========================

    app.get(
        '/categories/tree',

        controller.getCategoryTree
    );

    // ==========================
    // GET CATEGORY BY SLUG
    // ==========================

    app.get('/categories/slug/:slug', {
        preHandler: [
            validate({
                params: slugParamsSchema
            })
        ]
    }, controller.getCategoryBySlug);

    // ==========================
    // GET CATEGORY BY ID
    // ==========================

    app.get('/categories/:id', {
        preHandler: [
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.getCategoryById);

    // ==========================
    // ADMIN CATEGORY LIST
    // ==========================

    app.get('/admin/categories', {
        preHandler: [
            authenticate,

            requirePermission(
                PERMISSIONS.CATEGORY_UPDATE
            ),

            validate({
                query: categoryQuerySchema
            })
        ]
    }, controller.getCategories);

    // ==========================
    // CREATE CATEGORY
    // ==========================

    app.post('/admin/categories', {
        preHandler: [
            authenticate,

            requirePermission(
                PERMISSIONS.CATEGORY_CREATE
            ),

            validate({
                body: validator.createCategorySchema
            })
        ]
    }, controller.createCategory);

    // ==========================
    // UPDATE CATEGORY
    // ==========================

    app.patch('/admin/categories/:id', {
        preHandler: [
            authenticate,

            requirePermission(
                PERMISSIONS.CATEGORY_UPDATE
            ),

            validate({
                params: idParamsSchema,

                body: validator.updateCategorySchema
            })
        ]
    }, controller.updateCategory);

    // ==========================
    // DELETE CATEGORY
    // ==========================

    app.delete('/admin/categories/:id', {
        preHandler: [
            authenticate,

            requirePermission(
                PERMISSIONS.CATEGORY_DELETE
            ),

            validate({
                params: idParamsSchema
            })
        ]
    }, controller.deleteCategory);
}

module.exports = categoryRoutes;
