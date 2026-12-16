
'use strict';

const {
    uploadSingleImage,
    uploadMultipleImages
} = require('../middleware/upload');

const response = require('../utils/response');

const {
    ROLES,
    SUCCESS_MESSAGES
} = require('../constants');

const {
    ForbiddenError
} = require('../errors');

// ==========================
// CHECK ROLE
// ==========================

function assertRole(actor, allowedRoles) {
    if (
        !actor ||
        !allowedRoles.includes(actor.role)
    ) {
        throw new ForbiddenError(
            'Bạn không có quyền tải ảnh lên'
        );
    }
}

// ==========================
// UPLOAD AVATAR
// ==========================

async function uploadAvatar(request, reply) {
    assertRole(request.user, [
        ROLES.CUSTOMER,
        ROLES.SUPPORT,
        ROLES.MANAGER
    ]);

    const result = await uploadSingleImage(
        request,
        'avatars'
    );

    return response.created(
        reply,
        result,
        SUCCESS_MESSAGES.FILE_UPLOADED
    );
}

// ==========================
// UPLOAD PRODUCT IMAGES
// ==========================

async function uploadProductImages(request, reply) {
    assertRole(request.user, [
        ROLES.MANAGER
    ]);

    const result = await uploadMultipleImages(
        request,
        'products'
    );

    return response.created(
        reply,
        result,
        SUCCESS_MESSAGES.FILE_UPLOADED
    );
}

// ==========================
// UPLOAD CATEGORY IMAGE
// ==========================

async function uploadCategoryImage(request, reply) {
    assertRole(request.user, [
        ROLES.MANAGER
    ]);

    const result = await uploadSingleImage(
        request,
        'categories'
    );

    return response.created(
        reply,
        result,
        SUCCESS_MESSAGES.FILE_UPLOADED
    );
}

// ==========================
// UPLOAD REVIEW IMAGES
// ==========================

async function uploadReviewImages(request, reply) {
    assertRole(request.user, [
        ROLES.CUSTOMER
    ]);

    const result = await uploadMultipleImages(
        request,
        'reviews'
    );

    return response.created(
        reply,
        result,
        SUCCESS_MESSAGES.FILE_UPLOADED
    );
}

module.exports = {
    uploadAvatar,
    uploadProductImages,
    uploadCategoryImage,
    uploadReviewImages
};
