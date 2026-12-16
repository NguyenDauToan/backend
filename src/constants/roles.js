'use strict';

const ROLES = Object.freeze({
    CUSTOMER: 'CUSTOMER',
    SUPPORT: 'SUPPORT',
    MANAGER: 'MANAGER'
});

const ROLE_VALUES = Object.freeze(
    Object.values(ROLES)
);

const STAFF_ROLES = Object.freeze([
    ROLES.SUPPORT,
    ROLES.MANAGER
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

module.exports = {
    ROLES,
    ROLE_VALUES,
    STAFF_ROLES,
    ROLE_LABELS,
    ROLE_LEVELS
};