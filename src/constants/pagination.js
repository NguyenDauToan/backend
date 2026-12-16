'use strict';

const PAGINATION = Object.freeze({
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 20,
    MIN_LIMIT: 1,
    MAX_LIMIT: 100,

    MAX_OFFSET: 10000,

    DEFAULT_SORT_BY: 'createdAt',
    DEFAULT_SORT_ORDER: 'desc',

    CURSOR_DEFAULT_LIMIT: 20,
    CURSOR_MAX_LIMIT: 100
});

const SORT_ORDER = Object.freeze({
    ASC: 'asc',
    DESC: 'desc'
});

const PRODUCT_SORT_FIELDS = Object.freeze([
    'createdAt',
    'updatedAt',
    'name',
    'price',
    'soldCount',
    'averageRating',
    'viewCount'
]);

const ORDER_SORT_FIELDS = Object.freeze([
    'createdAt',
    'updatedAt',
    'totalAmount',
    'status'
]);

const USER_SORT_FIELDS = Object.freeze([
    'createdAt',
    'updatedAt',
    'fullName',
    'lastLoginAt'
]);

function parsePositiveInteger(value, fallback) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return fallback;
    }

    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        throw new RangeError('Invalid pagination value');
    }

    const parsed = Number(value);

    if (
        !Number.isSafeInteger(parsed) ||
        parsed < 1
    ) {
        throw new RangeError('Invalid pagination value');
    }

    return parsed;
}

function normalizePagination(page, limit) {
    const safePage = parsePositiveInteger(
        page,
        PAGINATION.DEFAULT_PAGE
    );

    const safeLimit = Math.min(
        parsePositiveInteger(
            limit,
            PAGINATION.DEFAULT_LIMIT
        ),
        PAGINATION.MAX_LIMIT
    );

    const skip = (safePage - 1) * safeLimit;

    if (
        !Number.isSafeInteger(skip) ||
        skip > PAGINATION.MAX_OFFSET
    ) {
        throw new RangeError(
            'Pagination offset exceeded. Use cursor pagination.'
        );
    }

    return {
        page: safePage,
        limit: safeLimit,
        skip
    };
}

module.exports = {
    PAGINATION,
    SORT_ORDER,
    PRODUCT_SORT_FIELDS,
    ORDER_SORT_FIELDS,
    USER_SORT_FIELDS,
    normalizePagination
};