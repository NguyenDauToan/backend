
'use strict';

const productService = require(
    '../services/product'
);

const response = require('../utils/response');

const {
    SUCCESS_MESSAGES
} = require('../constants');

// ==========================
// GET PRODUCT LIST
// ==========================

async function getProducts(request, reply) {
    const result =
        await productService.getProducts(
            request.query
        );

    return response.paginated(
        reply,

        result.items,

        result.pagination
    );
}

// ==========================
// GET PRODUCT DETAIL
// ==========================

async function getProductById(request, reply) {
    const result =
        await productService.getProductById(
            request.params.id
        );

    return response.success(
        reply,
        result
    );
}

// ==========================
// GET PRODUCT BY SLUG
// ==========================

async function getProductBySlug(request, reply) {
    const result =
        await productService.getProductBySlug(
            request.params.slug
        );

    return response.success(
        reply,
        result
    );
}

// ==========================
// FEATURED PRODUCTS
// ==========================

async function getFeaturedProducts(request, reply) {
    const result =
        await productService.getFeaturedProducts(
            request.query?.limit ?? 10
        );

    return response.success(
        reply,
        result
    );
}

// ==========================
// BEST SELLING PRODUCTS
// ==========================

async function getBestSellingProducts(
    request,
    reply
) {
    const result =
        await productService.getBestSellingProducts(
            request.query?.limit ?? 10
        );

    return response.success(
        reply,
        result
    );
}

// ==========================
// RELATED PRODUCTS
// ==========================

async function getRelatedProducts(request, reply) {
    const result =
        await productService.getRelatedProducts(
            request.params.id,

            request.query?.limit ?? 10
        );

    return response.success(
        reply,
        result
    );
}

// ==========================
// ADMIN PRODUCT LIST
// ==========================

async function getAdminProducts(request, reply) {
    const result =
        await productService.getAdminProducts(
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
// CREATE PRODUCT
// ==========================

async function createProduct(request, reply) {
    const result =
        await productService.createProduct(
            request.body,

            request.user
        );

    return response.created(
        reply,

        result,

        SUCCESS_MESSAGES.PRODUCT_CREATED
    );
}

// ==========================
// UPDATE PRODUCT
// ==========================

async function updateProduct(request, reply) {
    const result =
        await productService.updateProduct(
            request.params.id,

            request.body,

            request.user
        );

    return response.success(
        reply,

        result,

        SUCCESS_MESSAGES.PRODUCT_UPDATED
    );
}

// ==========================
// DELETE PRODUCT
// ==========================

async function deleteProduct(request, reply) {
    await productService.deleteProduct(
        request.params.id,

        request.user
    );

    return response.success(
        reply,

        null,

        SUCCESS_MESSAGES.PRODUCT_DELETED
    );
}

// ==========================
// CREATE PRODUCT VARIANT
// ==========================

async function createVariant(request, reply) {
    const result =
        await productService.createVariant(
            request.params.id,

            request.body,

            request.user
        );

    return response.created(
        reply,

        result,

        'Tạo biến thể sản phẩm thành công'
    );
}

// ==========================
// UPDATE PRODUCT VARIANT
// ==========================

async function updateVariant(request, reply) {
    const result =
        await productService.updateVariant(
            request.params.id,

            request.params.variantId,

            request.body,

            request.user
        );

    return response.success(
        reply,

        result,

        'Cập nhật biến thể sản phẩm thành công'
    );
}

module.exports = {
    getProducts,
    getProductById,
    getProductBySlug,
    getFeaturedProducts,
    getBestSellingProducts,
    getRelatedProducts,
    getAdminProducts,
    createProduct,
    updateProduct,
    deleteProduct,
    createVariant,
    updateVariant
};
