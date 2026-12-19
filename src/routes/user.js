
'use strict';

const controller = require('../controllers/user');

const validator = require('../validators/user');

const {
    idParamsSchema
} = require('../validators/common');

const {
    authenticate,
    requirePermission,
    validate
} = require('../middleware');

const {
    ROLES,
    CLIENT_TYPES,
    PERMISSIONS,
    ERROR_CODES
} = require('../constants');

const {
    ForbiddenError
} = require('../errors');

// ==========================================
// MANAGER WEB GUARD
// ==========================================

async function requireManagerWeb(request) {

    if (
        !request.user ||
        request.user.role !== ROLES.MANAGER
    ) {

        throw new ForbiddenError(

            'Chỉ quản lý mới có quyền thực hiện thao tác này',

            ERROR_CODES.PERMISSION_DENIED
        );
    }

    if (
        request.user.clientType !== CLIENT_TYPES.WEB
    ) {

        throw new ForbiddenError(

            'Thao tác chỉ được phép trên hệ thống quản trị',

            ERROR_CODES.CLIENT_ACCESS_DENIED
        );
    }
}

// ==========================================
// USER ROUTES
// ==========================================

async function userRoutes(app) {

    // ======================================
    // GET MY PROFILE
    // ======================================

    app.get('/users/me', {

        preHandler: [

            authenticate,

            requirePermission(
                PERMISSIONS.PROFILE_READ
            )
        ]

    }, controller.getProfile);

    // ======================================
    // UPDATE MY PROFILE
    // ======================================

    app.patch('/users/me', {

        preHandler: [

            authenticate,

            requirePermission(
                PERMISSIONS.PROFILE_UPDATE
            ),

            validate({

                body:
                    validator.updateProfileSchema
            })
        ]

    }, controller.updateProfile);

    // ======================================
    // GET USERS
    // ======================================

    app.get('/users', {

        preHandler: [

            authenticate,

            requirePermission(
                PERMISSIONS.USER_READ
            ),

            validate({

                query:
                    validator.userListQuerySchema
            })
        ]

    }, controller.getUsers);

    // ======================================
    // USER STATISTICS
    // ======================================

    app.get('/users/statistics', {

        preHandler: [

            authenticate,

            requireManagerWeb,

            requirePermission(
                PERMISSIONS.DASHBOARD_READ
            )
        ]

    }, controller.getStatistics);

    // ======================================
    // GET USER DETAIL
    // ======================================

    app.get('/users/:id', {

        preHandler: [

            authenticate,

            requirePermission(
                PERMISSIONS.USER_READ
            ),

            validate({

                params:
                    idParamsSchema
            })
        ]

    }, controller.getUserById);

    // ======================================
    // CREATE STAFF
    // MANAGER / SUPPORT / SHIPPER
    // ======================================

    app.post('/users/staff', {

        preHandler: [

            authenticate,

            requireManagerWeb,

            requirePermission(
                PERMISSIONS.USER_CREATE
            ),

            validate({

                body:
                    validator.createStaffSchema
            })
        ]

    }, controller.createStaff);

    // ======================================
    // UPDATE USER STATUS
    // ======================================

    app.patch('/users/:id/status', {

        preHandler: [

            authenticate,

            requireManagerWeb,

            requirePermission(
                PERMISSIONS.USER_BLOCK
            ),

            validate({

                params:
                    idParamsSchema,

                body:
                    validator.updateUserStatusSchema
            })
        ]

    }, controller.updateStatus);

    // ======================================
    // DELETE USER
    // ======================================

    app.delete('/users/:id', {

        preHandler: [

            authenticate,

            requireManagerWeb,

            requirePermission(
                PERMISSIONS.USER_DELETE
            ),

            validate({

                params:
                    idParamsSchema
            })
        ]

    }, controller.deleteUser);
}

// ==========================================
// EXPORT
// ==========================================

module.exports = userRoutes;
