'use strict';

const { ROLES } = require('./roles');

const PERMISSIONS = Object.freeze({
    // Profile
    PROFILE_READ: 'profile:read',
    PROFILE_UPDATE: 'profile:update',

    // Users
    USER_READ: 'user:read',
    USER_CREATE: 'user:create',
    USER_UPDATE: 'user:update',
    USER_BLOCK: 'user:block',
    USER_DELETE: 'user:delete',

    // ==========================================
    // SHIPPER MANAGEMENT
    // ==========================================

    SHIPPER_READ: 'shipper:read',

    SHIPPER_CREATE: 'shipper:create',

    SHIPPER_UPDATE: 'shipper:update',

    SHIPPER_BLOCK: 'shipper:block',

    SHIPPER_STATISTICS_READ: 'shipper:statistics:read',

    SHIPPER_REVOKE_DELIVERY: 'shipper:delivery:revoke',

    // ==========================================
    // SHIPPER SELF SERVICE
    // ==========================================

    SHIPPER_PROFILE_READ: 'shipper:profile:read',

    SHIPPER_AVAILABILITY_UPDATE:
        'shipper:availability:update',

    SHIPPER_DELIVERY_AVAILABLE:
        'shipper:delivery:available',

    SHIPPER_DELIVERY_READ_OWN:
        'shipper:delivery:read:own',

    SHIPPER_DELIVERY_ACCEPT:
        'shipper:delivery:accept',

    SHIPPER_DELIVERY_RELEASE:
        'shipper:delivery:release',

    SHIPPER_DELIVERY_PICKUP:
        'shipper:delivery:pickup',

    SHIPPER_DELIVERY_START:
        'shipper:delivery:start',

    SHIPPER_DELIVERY_LOCATION:
        'shipper:delivery:location',

    SHIPPER_DELIVERY_COMPLETE:
        'shipper:delivery:complete',

    SHIPPER_DELIVERY_FAIL:
        'shipper:delivery:fail',

    SHIPPER_HISTORY_READ:
        'shipper:history:read',

    SHIPPER_STATISTICS_READ_OWN:
        'shipper:statistics:read:own',

    SHIPPER_PROOF_UPLOAD:
        'shipper:proof:upload',

    // ==========================================
    // COD MANAGEMENT
    // ==========================================

    SHIPPER_COD_REPORT: 'shipper:cod:report',

    SHIPPER_COD_READ_OWN: 'shipper:cod:read:own',

    DELIVERY_COD_READ: 'delivery:cod:read',

    DELIVERY_COD_RECONCILE: 'delivery:cod:reconcile',

    // Products
    PRODUCT_READ: 'product:read',
    PRODUCT_CREATE: 'product:create',
    PRODUCT_UPDATE: 'product:update',
    PRODUCT_DELETE: 'product:delete',

    // Categories
    CATEGORY_READ: 'category:read',
    CATEGORY_CREATE: 'category:create',
    CATEGORY_UPDATE: 'category:update',
    CATEGORY_DELETE: 'category:delete',

    // Cart
    CART_READ: 'cart:read',
    CART_UPDATE: 'cart:update',

    // Orders
    ORDER_CREATE: 'order:create',
    ORDER_READ_OWN: 'order:read-own',
    ORDER_READ_ALL: 'order:read-all',
    ORDER_CANCEL_OWN: 'order:cancel-own',
    ORDER_UPDATE_STATUS: 'order:update-status',
    ORDER_CANCEL: 'order:cancel',

    // Payment
    PAYMENT_CREATE: 'payment:create',
    PAYMENT_READ_OWN: 'payment:read-own',
    PAYMENT_READ_ALL: 'payment:read-all',
    PAYMENT_REFUND: 'payment:refund',
    PAYMENT_CONFIRM: 'payment:confirm',

    // Inventory
    INVENTORY_READ: 'inventory:read',
    INVENTORY_IMPORT: 'inventory:import',
    INVENTORY_EXPORT: 'inventory:export',
    INVENTORY_ADJUST: 'inventory:adjust',

    // Address
    ADDRESS_READ: 'address:read',
    ADDRESS_MANAGE: 'address:manage',

    // Store
    STORE_READ: 'store:read',
    STORE_CREATE: 'store:create',
    STORE_UPDATE: 'store:update',
    STORE_DELETE: 'store:delete',

    // Delivery
    DELIVERY_TRACK_OWN: 'delivery:track-own',
    DELIVERY_READ_ALL: 'delivery:read-all',
    DELIVERY_UPDATE: 'delivery:update',

    // Voucher
    VOUCHER_READ: 'voucher:read',
    VOUCHER_USE: 'voucher:use',
    VOUCHER_CREATE: 'voucher:create',
    VOUCHER_UPDATE: 'voucher:update',
    VOUCHER_DELETE: 'voucher:delete',

    // Reviews
    REVIEW_READ: 'review:read',
    REVIEW_CREATE: 'review:create',
    REVIEW_UPDATE_OWN: 'review:update-own',
    REVIEW_MODERATE: 'review:moderate',
    REVIEW_REPLY: 'review:reply',

    // Favorites
    FAVORITE_MANAGE: 'favorite:manage',

    // Notifications
    NOTIFICATION_READ: 'notification:read',
    NOTIFICATION_UPDATE: 'notification:update',
    NOTIFICATION_SEND: 'notification:send',

    // Chat
    CHAT_CREATE: 'chat:create',
    CHAT_READ_OWN: 'chat:read-own',
    CHAT_SEND: 'chat:send',
    CHAT_SUPPORT: 'chat:support',
    CHAT_ASSIGN: 'chat:assign',
    CHAT_CLOSE: 'chat:close',

    // Support Tickets
    TICKET_CREATE: 'ticket:create',
    TICKET_READ_OWN: 'ticket:read-own',
    TICKET_READ_ALL: 'ticket:read-all',
    TICKET_UPDATE: 'ticket:update',
    TICKET_ASSIGN: 'ticket:assign',
    TICKET_CLOSE: 'ticket:close',

    // Dashboard
    DASHBOARD_READ: 'dashboard:read',
    REPORT_READ: 'report:read',
    REPORT_EXPORT: 'report:export',

    // System
    SETTING_READ: 'setting:read',
    SETTING_UPDATE: 'setting:update',
    AUDIT_LOG_READ: 'audit-log:read',

    // Upload
    FILE_UPLOAD: 'file:upload'
});

const P = PERMISSIONS;

const COMMON_PERMISSIONS = Object.freeze([
    P.PROFILE_READ,
    P.PROFILE_UPDATE,
    P.PRODUCT_READ,
    P.CATEGORY_READ,
    P.STORE_READ,
    P.REVIEW_READ,
    P.NOTIFICATION_READ,
    P.NOTIFICATION_UPDATE,
    P.FILE_UPLOAD
]);

const SHIPPER_PERMISSIONS = Object.freeze([

    // Profile

    PERMISSIONS.PROFILE_READ,
    PERMISSIONS.PROFILE_UPDATE,
    PERMISSIONS.SHIPPER_PROFILE_READ,

    // Availability

    PERMISSIONS.SHIPPER_AVAILABILITY_UPDATE,

    // Delivery

    PERMISSIONS.SHIPPER_DELIVERY_AVAILABLE,
    PERMISSIONS.SHIPPER_DELIVERY_READ_OWN,
    PERMISSIONS.SHIPPER_DELIVERY_ACCEPT,
    PERMISSIONS.SHIPPER_DELIVERY_RELEASE,
    PERMISSIONS.SHIPPER_DELIVERY_PICKUP,
    PERMISSIONS.SHIPPER_DELIVERY_START,
    PERMISSIONS.SHIPPER_DELIVERY_LOCATION,
    PERMISSIONS.SHIPPER_DELIVERY_COMPLETE,
    PERMISSIONS.SHIPPER_DELIVERY_FAIL,

    // History and statistics

    PERMISSIONS.SHIPPER_HISTORY_READ,
    PERMISSIONS.SHIPPER_STATISTICS_READ_OWN,

    // COD

    PERMISSIONS.SHIPPER_COD_REPORT,
    PERMISSIONS.SHIPPER_COD_READ_OWN,

    // Notification

    PERMISSIONS.NOTIFICATION_READ,
    PERMISSIONS.NOTIFICATION_UPDATE,

    // Delivery proof

    PERMISSIONS.SHIPPER_PROOF_UPLOAD
]);

const SHIPPER_MANAGEMENT_PERMISSIONS =
    Object.freeze([

        PERMISSIONS.SHIPPER_READ,

        PERMISSIONS.SHIPPER_CREATE,

        PERMISSIONS.SHIPPER_UPDATE,

        PERMISSIONS.SHIPPER_BLOCK,

        PERMISSIONS.SHIPPER_STATISTICS_READ,

        PERMISSIONS.SHIPPER_REVOKE_DELIVERY,

        PERMISSIONS.DELIVERY_COD_READ,

        PERMISSIONS.DELIVERY_COD_RECONCILE
    ]);

const ROLE_PERMISSIONS = Object.freeze({
    [ROLES.CUSTOMER]: Object.freeze([
        ...COMMON_PERMISSIONS,

        P.CART_READ,
        P.CART_UPDATE,

        P.ORDER_CREATE,
        P.ORDER_READ_OWN,
        P.ORDER_CANCEL_OWN,

        P.PAYMENT_CREATE,
        P.PAYMENT_READ_OWN,

        P.ADDRESS_READ,
        P.ADDRESS_MANAGE,

        P.DELIVERY_TRACK_OWN,

        P.VOUCHER_READ,
        P.VOUCHER_USE,

        P.REVIEW_CREATE,
        P.REVIEW_UPDATE_OWN,
        P.FAVORITE_MANAGE,

        P.CHAT_CREATE,
        P.CHAT_READ_OWN,
        P.CHAT_SEND,

        P.TICKET_CREATE,
        P.TICKET_READ_OWN
    ]),
    [ROLES.SHIPPER]: SHIPPER_PERMISSIONS,
    [ROLES.SUPPORT]: Object.freeze([
        ...COMMON_PERMISSIONS,

        P.USER_READ,

        P.ORDER_READ_ALL,

        P.PAYMENT_READ_ALL,

        P.DELIVERY_READ_ALL,

        P.VOUCHER_READ,

        P.REVIEW_REPLY,

        P.CHAT_SEND,
        P.CHAT_SUPPORT,
        P.CHAT_CLOSE,

        P.TICKET_READ_ALL,
        P.TICKET_UPDATE,
        P.TICKET_CLOSE
    ]),

    [ROLES.MANAGER]: Object.freeze([
        ...COMMON_PERMISSIONS,

        P.USER_READ,
        P.USER_CREATE,
        P.USER_UPDATE,
        P.USER_BLOCK,
        P.USER_DELETE,

        P.PRODUCT_CREATE,
        P.PRODUCT_UPDATE,
        P.PRODUCT_DELETE,

        P.CATEGORY_CREATE,
        P.CATEGORY_UPDATE,
        P.CATEGORY_DELETE,

        P.ORDER_READ_ALL,
        P.ORDER_UPDATE_STATUS,
        P.ORDER_CANCEL,

        P.PAYMENT_READ_ALL,
        P.PAYMENT_REFUND,
        P.PAYMENT_CONFIRM,

        P.INVENTORY_READ,
        P.INVENTORY_IMPORT,
        P.INVENTORY_EXPORT,
        P.INVENTORY_ADJUST,

        P.STORE_CREATE,
        P.STORE_UPDATE,
        P.STORE_DELETE,

        P.DELIVERY_READ_ALL,
        P.DELIVERY_UPDATE,

        P.VOUCHER_READ,
        P.VOUCHER_CREATE,
        P.VOUCHER_UPDATE,
        P.VOUCHER_DELETE,

        P.REVIEW_MODERATE,
        P.REVIEW_REPLY,

        P.NOTIFICATION_SEND,

        P.CHAT_SEND,
        P.CHAT_SUPPORT,
        P.CHAT_ASSIGN,
        P.CHAT_CLOSE,

        P.TICKET_READ_ALL,
        P.TICKET_UPDATE,
        P.TICKET_ASSIGN,
        P.TICKET_CLOSE,

        P.DASHBOARD_READ,
        P.REPORT_READ,
        P.REPORT_EXPORT,

        P.SETTING_READ,
        P.SETTING_UPDATE,
        P.AUDIT_LOG_READ,
        ...SHIPPER_MANAGEMENT_PERMISSIONS
    ])
});

// ==========================================
// VALIDATE ROLE PERMISSIONS
// ==========================================

const validPermissions = new Set(
    Object.values(PERMISSIONS)
);

for (const role of Object.values(ROLES)) {

    const permissions = ROLE_PERMISSIONS[role];

    if (!Array.isArray(permissions)) {

        throw new Error(
            `[RBAC] Missing permissions for role: ${role}`
        );
    }

    for (const permission of permissions) {

        if (
            typeof permission !== 'string' ||
            !validPermissions.has(permission)
        ) {

            throw new Error(
                `[RBAC] Invalid permission for role ${role}: ${String(permission)}`
            );
        }
    }
}

const permissionSets = new Map(
    Object.entries(ROLE_PERMISSIONS).map(
        ([role, permissions]) => [
            role,
            new Set(permissions)
        ]
    )
);

function hasPermission(role, permission) {

    if (
        typeof role !== 'string' ||
        typeof permission !== 'string' ||
        permission.trim().length === 0
    ) {
        return false;
    }

    return permissionSets
        .get(role)
        ?.has(permission) ?? false;
}

function hasAnyPermission(role, permissions = []) {
    return Array.isArray(permissions) &&
        permissions.some(
            permission => hasPermission(role, permission)
        );
}

function hasAllPermissions(role, permissions = []) {
    return Array.isArray(permissions) &&
        permissions.length > 0 &&
        permissions.every(
            permission => hasPermission(role, permission)
        );
}

function getRolePermissions(role) {
    return [...(permissionSets.get(role) || [])];
}

module.exports = {
    PERMISSIONS,
    ROLE_PERMISSIONS,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    getRolePermissions,
    SHIPPER_PERMISSIONS,
    SHIPPER_MANAGEMENT_PERMISSIONS
};