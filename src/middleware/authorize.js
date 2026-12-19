'use strict';

const {
    ROLES,
    PERMISSIONS,
    ERROR_CODES,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions
} = require('../constants');

const {
    UnauthorizedError,
    ForbiddenError
} = require('../errors');

function requireAuthenticatedUser(request) {
    if (!request.user?.id) {
        throw new UnauthorizedError(
            'Vui lòng đăng nhập'
        );
    }

    return request.user;
}

function authorize(...allowedRoles) {
    if (
        allowedRoles.length === 0 ||
        !allowedRoles.every(role =>
            Object.values(ROLES).includes(role)
        )
    ) {
        throw new Error('Invalid authorization roles');
    }

    return async function (request, reply) {
        const user = requireAuthenticatedUser(request);

        if (!allowedRoles.includes(user.role)) {
            throw new ForbiddenError(
                'Bạn không có quyền truy cập',
                ERROR_CODES.PERMISSION_DENIED
            );
        }
    };
}

function requirePermission(permission) {
    if (!Object.values(PERMISSIONS).includes(permission)) {
        throw new Error('Invalid permission');
    }

    return async function (request, reply) {
        const user = requireAuthenticatedUser(request);

        if (!hasPermission(user.role, permission)) {
            throw new ForbiddenError(
                'Bạn không có quyền thực hiện thao tác này',
                ERROR_CODES.PERMISSION_DENIED
            );
        }
    };
}

function requireAnyPermission(...permissions) {
    if (
        permissions.length === 0 ||
        !permissions.every(permission =>
            Object.values(PERMISSIONS).includes(permission)
        )
    ) {
        throw new Error('Invalid permissions');
    }

    return async function (request, reply) {
        const user = requireAuthenticatedUser(request);

        if (!hasAnyPermission(user.role, permissions)) {
            throw new ForbiddenError(
                'Bạn không có quyền truy cập',
                ERROR_CODES.PERMISSION_DENIED
            );
        }
    };
}

function requireAllPermissions(...permissions) {
    if (
        permissions.length === 0 ||
        !permissions.every(permission =>
            Object.values(PERMISSIONS).includes(permission)
        )
    ) {
        throw new Error('Invalid permissions');
    }

    return async function (request, reply) {
        const user = requireAuthenticatedUser(request);

        if (!hasAllPermissions(user.role, permissions)) {
            throw new ForbiddenError(
                'Bạn không có đủ quyền thực hiện thao tác',
                ERROR_CODES.PERMISSION_DENIED
            );
        }
    };
}

async function shipperOnly(request, reply) {

    if (!request.user) {

        throw new UnauthorizedError(
            'Authentication required'
        );
    }

    if (request.user.role !== ROLES.SHIPPER) {

        throw new ForbiddenError(
            'Shipper access required'
        );
    }
}

const customerOnly = authorize(ROLES.CUSTOMER);

const supportOnly = authorize(ROLES.SUPPORT);

const managerOnly = authorize(ROLES.MANAGER);

const staffOnly = authorize(
    ROLES.SUPPORT,
    ROLES.MANAGER
);

module.exports = {
    authorize,
    requirePermission,
    requireAnyPermission,
    requireAllPermissions,
    customerOnly,
    supportOnly,
    managerOnly,
    staffOnly,
    shipperOnly
};