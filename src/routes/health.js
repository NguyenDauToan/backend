
'use strict';

const controller = require('../controllers/health');

const {
    authenticate,
    managerOnly,
    requirePermission
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function healthRoutes(app) {

    // =====================================
    // LIVENESS
    // =====================================

    // Kiem tra Backend con hoat dong
    app.get('/health/live', {

        config: {
            rateLimit: {
                max: 120,
                timeWindow: 60000
            }
        }

    }, controller.liveness);


    // =====================================
    // READINESS
    // =====================================

    // Kiem tra Backend san sang nhan request
    app.get('/health/ready', {

        config: {
            rateLimit: {
                max: 30,
                timeWindow: 60000
            }
        }

    }, controller.readiness);


    // =====================================
    // MANAGER HEALTH
    // =====================================

    // Thong tin chi tiet he thong
    app.get('/admin/health', {

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.SETTING_READ)
        ]

    }, controller.getHealth);

}

module.exports = healthRoutes;
