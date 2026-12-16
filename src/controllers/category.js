
'use strict';

const categoryService = require(
    '../services/category'
);

const response = require('../utils/response');

const {
    SUCCESS_MESSAGES
} = require('../constants');

// ==========================
// GET CATEGORY TREE
// ==========================

async function getCategoryTree(request, reply) {
    const result =
        await categoryService.getCategoryTree();

    return response.success(
        reply,
        result
    );
}

// ==========================
// GET CATEGORY BY ID
// ==========================

async function getCategoryById(request, reply) {
    const result =
        await categoryService.getCategoryById(
            request.params.id
        );

    return response.success(
        reply,
        result
    );
}

// ==========================
// GET CATEGORY BY SLUG
// ==========================

async function getCategoryBySlug(request, reply) {
    const result =
        await categoryService.getCategoryBySlug(
            request.params.slug
        );

    return response.success(
        reply,
        result
    );
}

// ==========================
// ADMIN CATEGORY LIST
// ==========================

async function getCategories(request, reply) {
    const result =
        await categoryService.getCategories(
            request.query,

            request.user
        );

    return response.paginated(
        reply,

        result.items,

        result.pagination
    );
}

// ==========================
// CREATE CATEGORY
// ==========================

async function createCategory(request, reply) {
    const result =
        await categoryService.createCategory(
            request.body,

            request.user
        );

    return response.created(
        reply,

        result,

        'Tạo danh mục thành công'
    );
}

// ==========================
// UPDATE CATEGORY
// ==========================

async function updateCategory(request, reply) {
    const result =
        await categoryService.updateCategory(
            request.params.id,

            request.body,

            request.user
        );

    return response.success(
        reply,

        result,

        SUCCESS_MESSAGES.UPDATED
    );
}

// ==========================
// DELETE CATEGORY
// ==========================

async function deleteCategory(request, reply) {
    await categoryService.deleteCategory(
        request.params.id,

        request.user
    );

    return response.success(
        reply,

        null,

        SUCCESS_MESSAGES.DELETED
    );
}

module.exports = {
    getCategoryTree,
    getCategoryById,
    getCategoryBySlug,
    getCategories,
    createCategory,
    updateCategory,
    deleteCategory
};
