
'use strict';

const userService = require('../services/user');

const response = require('../utils/response');

const {
    SUCCESS_MESSAGES
} = require('../constants');

// ==========================
// GET PROFILE
// ==========================

async function getProfile(request, reply) {
    const result = await userService.getProfile(
        request.user.id
    );

    return response.success(
        reply,
        result
    );
}

// ==========================
// UPDATE PROFILE
// ==========================

async function updateProfile(request, reply) {
    const result = await userService.updateProfile(
        request.user.id,

        request.body
    );

    return response.success(
        reply,

        result,

        SUCCESS_MESSAGES.UPDATED
    );
}

// ==========================
// GET USER BY ID
// ==========================

async function getUserById(request, reply) {
    const result = await userService.getUserById(
        request.params.id,

        request.user
    );

    return response.success(
        reply,
        result
    );
}

// ==========================
// GET USER LIST
// ==========================

async function getUsers(request, reply) {
    const result = await userService.getUsers(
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
// CREATE STAFF ACCOUNT
// ==========================

async function createStaff(request, reply) {
    const result = await userService.createStaff(
        request.body,

        request.user
    );

    return response.created(
        reply,

        result,

        'Tạo tài khoản nhân viên thành công'
    );
}

// ==========================
// UPDATE USER STATUS
// ==========================

async function updateStatus(request, reply) {
    const result = await userService.updateStatus(
        request.params.id,

        request.body.status,

        request.user
    );

    return response.success(
        reply,

        result,

        'Cập nhật trạng thái tài khoản thành công'
    );
}

// ==========================
// DELETE USER
// ==========================

async function deleteUser(request, reply) {
    await userService.deleteUser(
        request.params.id,

        request.user
    );

    return response.success(
        reply,

        null,

        SUCCESS_MESSAGES.DELETED
    );
}

// ==========================
// USER STATISTICS
// ==========================

async function getStatistics(request, reply) {
    const result = await userService.getStatistics(
        request.user
    );

    return response.success(
        reply,
        result
    );
}

module.exports = {
    getProfile,
    updateProfile,
    getUserById,
    getUsers,
    createStaff,
    updateStatus,
    deleteUser,
    getStatistics
};
