'use strict';

const {
    PAGINATION,
    normalizePagination
} = require('../constants');

const {
    isValidObjectId,
    toObjectId
} = require('./objectId');

function getPagination(query = {}) {
    return normalizePagination(
        query.page,
        query.limit
    );
}

function buildPagination(total, page, limit) {
    if (
        !Number.isSafeInteger(total) ||
        total < 0 ||
        !Number.isSafeInteger(page) ||
        page < 1 ||
        !Number.isSafeInteger(limit) ||
        limit < 1
    ) {
        throw new RangeError('Invalid pagination');
    }

    const totalPages = Math.ceil(total / limit);

    return {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
        nextPage: page < totalPages
            ? page + 1
            : null,
        previousPage: page > 1
            ? page - 1
            : null
    };
}

function getSort(
    sortBy,
    sortOrder,
    allowedFields = []
) {
    const field = allowedFields.includes(sortBy)
        ? sortBy
        : PAGINATION.DEFAULT_SORT_BY;

    const direction = sortOrder === 'asc'
        ? 1
        : -1;

    return {
        [field]: direction,
        _id: direction
    };
}

function encodeCursor(document) {
    if (!isValidObjectId(document._id)) {
        throw new Error('Invalid cursor ID');
    }

    const createdAt = new Date(document.createdAt);

    if (Number.isNaN(createdAt.getTime())) {
        throw new Error('Invalid cursor date');
    }

    return Buffer.from(
        JSON.stringify({
            id: String(document._id),
            createdAt: createdAt.toISOString()
        }),
        'utf8'
    ).toString('base64url');
}

function decodeCursor(cursor) {
    if (!cursor) {
        return null;
    }

    if (
        typeof cursor !== 'string' ||
        cursor.length > 512
    ) {
        throw new Error('Invalid cursor');
    }

    try {
        const data = JSON.parse(
            Buffer.from(
                cursor,
                'base64url'
            ).toString('utf8')
        );

        if (!isValidObjectId(data.id)) {
            throw new Error('Invalid cursor ID');
        }

        const createdAt = new Date(data.createdAt);

        if (Number.isNaN(createdAt.getTime())) {
            throw new Error('Invalid cursor date');
        }

        return {
            id: toObjectId(data.id),
            createdAt
        };
    } catch {
        throw new Error('Invalid pagination cursor');
    }
}

function buildCursorFilter(cursor) {
    const decoded = decodeCursor(cursor);

    if (!decoded) {
        return {};
    }

    return {
        $or: [
            {
                createdAt: {
                    $lt: decoded.createdAt
                }
            },
            {
                createdAt: decoded.createdAt,
                _id: {
                    $lt: decoded.id
                }
            }
        ]
    };
}

function buildCursorResult(items, limit) {
    if (
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > PAGINATION.CURSOR_MAX_LIMIT
    ) {
        throw new RangeError('Invalid cursor limit');
    }

    const hasMore = items.length > limit;

    const data = hasMore
        ? items.slice(0, limit)
        : items;

    const lastItem = data[data.length - 1];

    return {
        items: data,
        hasMore,
        nextCursor: hasMore && lastItem
            ? encodeCursor(lastItem)
            : null
    };
}

module.exports = {
    getPagination,
    buildPagination,
    getSort,
    encodeCursor,
    decodeCursor,
    buildCursorFilter,
    buildCursorResult
};