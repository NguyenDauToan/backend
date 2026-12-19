
'use strict';

const controller = require('../controllers/upload');

const {
    authenticate,
    customerOnly,
    managerOnly,
    requirePermission,
    uploadRateLimit
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function uploadRoutes(app) {

    // =====================================
    // AVATAR UPLOAD
    // =====================================

    // Upload anh dai dien
    app.post('/uploads/avatar', {

        config: {
            rateLimit: uploadRateLimit
        },

        preHandler: [
            authenticate,
            requirePermission(PERMISSIONS.FILE_UPLOAD),
            requirePermission(PERMISSIONS.PROFILE_UPDATE)
        ]

    }, controller.uploadAvatar);


    // =====================================
    // PRODUCT UPLOAD
    // =====================================

    // Upload anh san pham
    app.post('/uploads/products', {

        config: {
            rateLimit: uploadRateLimit
        },

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.FILE_UPLOAD),
            requirePermission(PERMISSIONS.PRODUCT_UPDATE)
        ]

    }, controller.uploadProductImages);


    // =====================================
    // CATEGORY UPLOAD
    // =====================================

    // Upload anh danh muc
    app.post('/uploads/category', {

        config: {
            rateLimit: uploadRateLimit
        },

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.FILE_UPLOAD),
            requirePermission(PERMISSIONS.CATEGORY_UPDATE)
        ]

    }, controller.uploadCategoryImage);


    // =====================================
    // REVIEW UPLOAD
    // =====================================

    // Upload anh danh gia
    app.post('/uploads/reviews', {

        config: {
            rateLimit: uploadRateLimit
        },

        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.FILE_UPLOAD),
            requirePermission(PERMISSIONS.REVIEW_CREATE)
        ]

    }, controller.uploadReviewImages);

}

module.exports = uploadRoutes;
