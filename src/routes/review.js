
'use strict';

const { z } = require('zod');

const controller = require('../controllers/review');

const validator = require('../validators/review');

const {
    objectIdSchema,
    idParamsSchema,
    paginationSchema
} = require('../validators/common');

const {
    authenticate,
    customerOnly,
    staffOnly,
    managerOnly,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

const productIdParamsSchema = z.object({
    productId: objectIdSchema
}).strict();

async function reviewRoutes(app) {

    // =====================================
    // PUBLIC REVIEW ROUTES
    // =====================================

    // Xem danh gia san pham
    app.get('/products/:productId/reviews', {
        preHandler: [
            validate({
                params: productIdParamsSchema,
                query: validator.reviewQuerySchema
            })
        ]
    }, controller.getProductReviews);


    // =====================================
    // CUSTOMER REVIEW ROUTES
    // =====================================

    // Tao danh gia
    app.post('/reviews', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.REVIEW_CREATE),
            validate({
                body: validator.createReviewSchema
            })
        ]
    }, controller.createReview);

    // Danh gia cua toi
    app.get('/reviews/me', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.REVIEW_READ),
            validate({
                query: validator.reviewQuerySchema
            })
        ]
    }, controller.getMyReviews);

    // Cap nhat danh gia
    app.patch('/reviews/:id', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(
                PERMISSIONS.REVIEW_UPDATE_OWN
            ),
            validate({
                params: idParamsSchema,
                body: validator.updateReviewSchema
            })
        ]
    }, controller.updateReview);

    // Xoa danh gia
    app.delete('/reviews/:id', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(
                PERMISSIONS.REVIEW_UPDATE_OWN
            ),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.deleteReview);


    // =====================================
    // FAVORITE ROUTES
    // =====================================

    // Danh sach san pham yeu thich
    app.get('/favorites', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(
                PERMISSIONS.FAVORITE_MANAGE
            ),
            validate({
                query: paginationSchema
            })
        ]
    }, controller.getFavorites);

    // Kiem tra san pham yeu thich
    app.get('/favorites/:productId', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(
                PERMISSIONS.FAVORITE_MANAGE
            ),
            validate({
                params: productIdParamsSchema
            })
        ]
    }, controller.isFavorite);

    // Them san pham yeu thich
    app.post('/favorites/:productId', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(
                PERMISSIONS.FAVORITE_MANAGE
            ),
            validate({
                params: productIdParamsSchema
            })
        ]
    }, controller.addFavorite);

    // Xoa san pham yeu thich
    app.delete('/favorites/:productId', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(
                PERMISSIONS.FAVORITE_MANAGE
            ),
            validate({
                params: productIdParamsSchema
            })
        ]
    }, controller.removeFavorite);


    // =====================================
    // STAFF REVIEW ROUTES
    // =====================================

    // Danh sach danh gia
    app.get('/admin/reviews', {
        preHandler: [
            authenticate,
            staffOnly,
            requirePermission(
                PERMISSIONS.REVIEW_REPLY
            ),
            validate({
                query: validator.reviewQuerySchema
            })
        ]
    }, controller.getReviews);

    // Phan hoi danh gia
    app.post('/admin/reviews/:id/reply', {
        preHandler: [
            authenticate,
            staffOnly,
            requirePermission(
                PERMISSIONS.REVIEW_REPLY
            ),
            validate({
                params: idParamsSchema,
                body: validator.replyReviewSchema
            })
        ]
    }, controller.replyReview);

    // Kiem duyet danh gia
    app.patch('/admin/reviews/:id/status', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(
                PERMISSIONS.REVIEW_MODERATE
            ),
            validate({
                params: idParamsSchema,
                body: validator.moderateReviewSchema
            })
        ]
    }, controller.moderateReview);

}

module.exports = reviewRoutes;
