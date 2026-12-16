'use strict';

function createSlug(value, maxLength = 120) {
    if (
        typeof value !== 'string' ||
        !Number.isInteger(maxLength) ||
        maxLength < 1
    ) {
        throw new Error('Invalid slug input');
    }

    return value
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, maxLength)
        .replace(/-+$/g, '');
}

function createSlugWithSuffix(value, suffix) {
    const safeSuffix = createSlug(
        String(suffix),
        40
    );

    if (!safeSuffix) {
        throw new Error('Invalid slug suffix');
    }

    const slug = createSlug(
        value,
        119 - safeSuffix.length
    );

    return slug
        ? `${slug}-${safeSuffix}`
        : safeSuffix;
}

module.exports = {
    createSlug,
    createSlugWithSuffix
};