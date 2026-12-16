'use strict';

const FORBIDDEN_KEYS = new Set([
    '__proto__',
    'prototype',
    'constructor'
]);

function sanitizeString(value, maxLength = 1000) {
    if (typeof value !== 'string') {
        throw new TypeError('Expected a string');
    }

    const result = value
        .replace(/\u0000/g, '')
        .trim();

    if (result.length > maxLength) {
        throw new RangeError('String is too long');
    }

    return result;
}

function normalizeEmail(email) {
    return sanitizeString(email, 254)
        .toLowerCase();
}

function escapeRegex(value) {
    if (typeof value !== 'string') {
        throw new TypeError('Expected a string');
    }

    return value.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
    );
}

function sanitizeMongoInput(value, depth = 0) {
    if (depth > 20) {
        throw new Error('Input nesting limit exceeded');
    }

    if (Array.isArray(value)) {
        if (value.length > 1000) {
            throw new Error('Input array is too large');
        }

        return value.map(item =>
            sanitizeMongoInput(item, depth + 1)
        );
    }

    if (value !== null && typeof value === 'object') {
        const prototype = Object.getPrototypeOf(value);

        if (
            prototype !== Object.prototype &&
            prototype !== null
        ) {
            throw new Error('Invalid input object');
        }

        const result = {};

        for (const [key, item] of Object.entries(value)) {
            if (
                FORBIDDEN_KEYS.has(key) ||
                key.startsWith('$') ||
                key.includes('.') ||
                key.includes('\u0000')
            ) {
                throw new Error('Invalid input key');
            }

            result[key] = sanitizeMongoInput(
                item,
                depth + 1
            );
        }

        return result;
    }

    return value;
}

function pickFields(source, allowedFields = []) {
    const result = {};

    if (!source || typeof source !== 'object') {
        return result;
    }

    for (const field of allowedFields) {
        if (
            !FORBIDDEN_KEYS.has(field) &&
            Object.hasOwn(source, field)
        ) {
            result[field] = source[field];
        }
    }

    return result;
}

function omitFields(source, excludedFields = []) {
    if (!source || typeof source !== 'object') {
        return {};
    }

    const excluded = new Set(excludedFields);

    return Object.fromEntries(
        Object.entries(source).filter(
            ([key]) =>
                !excluded.has(key) &&
                !FORBIDDEN_KEYS.has(key)
        )
    );
}

module.exports = {
    sanitizeString,
    normalizeEmail,
    escapeRegex,
    sanitizeMongoInput,
    pickFields,
    omitFields
};