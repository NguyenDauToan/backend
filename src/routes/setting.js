
'use strict';

const controller = require('../controllers/setting');

const validator = require('../validators/setting');

const {
    authenticate,
    managerOnly,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function settingRoutes(app) {

    // =====================================
    // PUBLIC SETTINGS
    // =====================================

    // Lay cau hinh cong khai
    app.get('/settings/public', {

        config: {
            rateLimit: {
                max: 60,
                timeWindow: 60000
            }
        }

    }, controller.getPublicSettings);


    // =====================================
    // MANAGER SETTINGS
    // =====================================

    // Lay danh sach cau hinh
    app.get('/admin/settings', {

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.SETTING_READ),
            validate({
                query: validator.settingQuerySchema
            })
        ]

    }, controller.getSettings);


    // Cap nhat nhieu cau hinh
    app.patch('/admin/settings', {

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.SETTING_UPDATE),
            validate({
                body: validator.updateSettingsSchema
            })
        ]

    }, controller.updateSettings);


    // Cap nhat mot cau hinh
    app.patch('/admin/settings/:key', {

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.SETTING_UPDATE),
            validate({
                params: validator.settingParamsSchema,
                body: validator.updateSettingSchema
            })
        ]

    }, controller.updateSetting);


    // Khoi phuc cau hinh mac dinh
    app.post('/admin/settings/:key/reset', {

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.SETTING_UPDATE),
            validate({
                params: validator.settingParamsSchema
            })
        ]

    }, controller.resetSetting);

}

module.exports = settingRoutes;
