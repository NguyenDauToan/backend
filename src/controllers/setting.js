
'use strict';

const settingService = require('../services/setting');

const response = require('../utils/response');

const { ROLES } = require('../constants');

const { ForbiddenError } = require('../errors');

// ==========================
// CHECK MANAGER
// ==========================

function assertManager(actor) {
    if (!actor || actor.role !== ROLES.MANAGER) {
        throw new ForbiddenError(
            'Bạn không có quyền quản lý cấu hình'
        );
    }
}

// ==========================
// GET PUBLIC SETTINGS
// ==========================

async function getPublicSettings(request, reply) {
    const result =
        await settingService.getPublicSettings();

    return response.success(reply, result);
}

// ==========================
// GET ALL SETTINGS
// ==========================

async function getSettings(request, reply) {
    assertManager(request.user);

    const result = await settingService.getSettings(
        request.query,
        request.user
    );

    return response.success(reply, result);
}

// ==========================
// UPDATE SINGLE SETTING
// ==========================

async function updateSetting(request, reply) {
    assertManager(request.user);

    const result =
        await settingService.updateSetting(
            request.params.key,
            request.body.value,
            request.user
        );

    return response.success(
        reply,
        result,
        'Cập nhật cấu hình thành công'
    );
}

// ==========================
// UPDATE MULTIPLE SETTINGS
// ==========================

async function updateSettings(request, reply) {
    assertManager(request.user);

    const result =
        await settingService.updateSettings(
            request.body.items,
            request.user
        );

    return response.success(
        reply,
        result,
        'Cập nhật cấu hình thành công'
    );
}

// ==========================
// RESET SETTING
// ==========================

async function resetSetting(request, reply) {
    assertManager(request.user);

    const result =
        await settingService.resetSetting(
            request.params.key,
            request.user
        );

    return response.success(
        reply,
        result,
        'Khôi phục cấu hình mặc định thành công'
    );
}

module.exports = {
    getPublicSettings,
    getSettings,
    updateSetting,
    updateSettings,
    resetSetting
};
