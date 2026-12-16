
'use strict';

const reviewService = require('../services/review');

const response = require('../utils/response');

const {
    SUCCESS_MESSAGES
} = require('../constants');

// ==========================
// CREATE REVIEW
// ==========================

async function createReview(request, reply) {
    const result = await reviewService.createReview(
        request.body,
        request.user
    );

    return response.created(
        reply,
        result,
        SUCCESS_MESSAGES.REVIEW_CREATED
    );
}

// ==========================
// GET PRODUCT REVIEWS
// ==========================

async function getProductReviews(request, reply) {
    const result =
        await reviewService.getProductReviews(
            request.params.id,
            request.query
        );

    return response.paginated(
        reply,
        result.items,
        result.pagination
    );
}

// ==========================
// GET MY REVIEWS
// ==========================

async function getMyReviews(request, reply) {
    const result = await reviewService.getMyReviews(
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
// UPDATE REVIEW
// ==========================

async function updateReview(request, reply) {
    const result = await reviewService.updateReview(
        request.params.id,
        request.body,
        request.user
    );

    return response.success(
        reply,
        result,
        'Cập nhật đánh giá thành công'
    );
}

// ==========================
// DELETE REVIEW
// ==========================

async function deleteReview(request, reply) {
    await reviewService.deleteReview(
        request.params.id,
        request.user
    );

    return response.success(
        reply,
        null,
        'Xóa đánh giá thành công'
    );
}

// ==========================
// MODERATE REVIEW
// ==========================

async function moderateReview(request, reply) {
    const result =
        await reviewService.moderateReview(
            request.params.id,
            request.body.status,
            request.user
        );

    return response.success(
        reply,
        result,
        'Kiểm duyệt đánh giá thành công'
    );
}

// ==========================
// REPLY REVIEW
// ==========================

async function replyReview(request, reply) {
    const result = await reviewService.replyReview(
        request.params.id,
        request.body,
        request.user
    );

    return response.success(
        reply,
        result,
        'Phản hồi đánh giá thành công'
    );
}

// ==========================
// ADMIN REVIEW LIST
// ==========================

async function getReviews(request, reply) {
    const result = await reviewService.getReviews(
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
// ADD FAVORITE
// ==========================

async function addFavorite(request, reply) {
    const result = await reviewService.addFavorite(
        request.params.id,
        request.user
    );

    return response.success(
        reply,
        result,
        'Đã thêm sản phẩm yêu thích'
    );
}

// ==========================
// REMOVE FAVORITE
// ==========================

async function removeFavorite(request, reply) {
    await reviewService.removeFavorite(
        request.params.id,
        request.user
    );

    return response.success(
        reply,
        null,
        'Đã xóa sản phẩm yêu thích'
    );
}

// ==========================
// CHECK FAVORITE
// ==========================

async function isFavorite(request, reply) {
    const result = await reviewService.isFavorite(
        request.params.id,
        request.user
    );

    return response.success(reply, result);
}

// ==========================
// GET FAVORITES
// ==========================

async function getFavorites(request, reply) {
    const result = await reviewService.getFavorites(
        request.query,
        request.user
    );

    return response.paginated(
        reply,
        result.items,
        result.pagination
    );
}

module.exports = {
    createReview,
    getProductReviews,
    getMyReviews,
    updateReview,
    deleteReview,
    moderateReview,
    replyReview,
    getReviews,
    addFavorite,
    removeFavorite,
    isFavorite,
    getFavorites
};
