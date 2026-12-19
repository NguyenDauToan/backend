'use strict';

const ROLES = Object.freeze({
    CUSTOMER: 'CUSTOMER',
    SUPPORT: 'SUPPORT',
    MANAGER: 'MANAGER',
    SHIPPER: 'SHIPPER'
});

const ROLE_VALUES = Object.freeze(
    Object.values(ROLES)
);

const STAFF_ROLES = Object.freeze([
    ROLES.SUPPORT,
    ROLES.MANAGER,
    ROLES.SHIPPER
]);

const ROLE_LABELS = Object.freeze({
    [ROLES.CUSTOMER]: 'Khách hàng',
    [ROLES.SUPPORT]: 'Chăm sóc khách hàng',
    [ROLES.MANAGER]: 'Quản lý'
});

const ROLE_LEVELS = Object.freeze({
    [ROLES.CUSTOMER]: 1,
    [ROLES.SUPPORT]: 2,
    [ROLES.MANAGER]: 3
});
const WEB_ROLES = Object.freeze([
    ROLES.MANAGER,
    ROLES.SUPPORT
]);

const MOBILE_ROLES = Object.freeze([
    ROLES.CUSTOMER,
    ROLES.SHIPPER
]);

const GOOGLE_AUTH_ROLES = Object.freeze([
    ROLES.CUSTOMER
]);
const CLIENT_TYPES = Object.freeze({
    WEB: 'WEB',
    MOBILE: 'MOBILE'
});
function isStaffRole(role) {
    return STAFF_ROLES.includes(role);
}

function isWebRole(role) {
    return WEB_ROLES.includes(role);
}

function isMobileRole(role) {
    return MOBILE_ROLES.includes(role);
}

function isGoogleAuthRole(role) {
    return GOOGLE_AUTH_ROLES.includes(role);
}
module.exports = {
    ROLES,
    ROLE_VALUES,
    STAFF_ROLES,
    ROLE_LABELS,
    ROLE_LEVELS,
    WEB_ROLES,
    MOBILE_ROLES,
    GOOGLE_AUTH_ROLES,
    isStaffRole,
    isWebRole,
    isMobileRole,
    isGoogleAuthRole,
    CLIENT_TYPES,
};