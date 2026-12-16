'use strict';

const {
    randomBytes,
    randomUUID,
    createHash
} = require('node:crypto');

const { ROLES } = require('../constants');

function generateRefreshToken() {
    return randomBytes(64).toString('base64url');
}

function hashToken(token) {
    if (
        typeof token !== 'string' ||
        token.length === 0
    ) {
        throw new Error('Invalid token');
    }

    return createHash('sha256')
        .update(token)
        .digest('hex');
}

function generateTokenId() {
    return randomUUID();
}

function extractBearerToken(authorization) {
    if (typeof authorization !== 'string') {
        return null;
    }

    const match = authorization.match(
        /^Bearer\s+([^\s]+)$/i
    );

    return match ? match[1] : null;
}

function parseTokenDuration(duration) {
    if (
        Number.isSafeInteger(duration) &&
        duration > 0
    ) {
        const milliseconds = duration * 1000;

        if (!Number.isSafeInteger(milliseconds)) {
            throw new Error('Invalid token duration');
        }

        return milliseconds;
    }

    if (typeof duration !== 'string') {
        throw new Error('Invalid token duration');
    }

    const match = duration.match(
        /^(\d+)(ms|s|m|h|d|w)$/
    );

    if (!match) {
        throw new Error('Invalid token duration');
    }

    const units = {
        ms: 1,
        s: 1000,
        m: 60000,
        h: 3600000,
        d: 86400000,
        w: 604800000
    };

    const result =
        Number(match[1]) * units[match[2]];

    if (
        !Number.isSafeInteger(result) ||
        result <= 0
    ) {
        throw new Error('Invalid token duration');
    }

    return result;
}

function getTokenExpiry(duration) {
    const expiresAt = new Date(
        Date.now() + parseTokenDuration(duration)
    );

    if (Number.isNaN(expiresAt.getTime())) {
        throw new Error('Invalid token expiry');
    }

    return expiresAt;
}

function buildAccessTokenPayload(user, sessionId) {
    if (
        !user?._id ||
        !Object.values(ROLES).includes(user.role) ||
        !sessionId
    ) {
        throw new Error('Invalid token payload');
    }

    return {
        sub: String(user._id),
        role: user.role,
        sid: String(sessionId),
        jti: generateTokenId(),
        type: 'access'
    };
}

function isTokenExpired(expiresAt) {
    const timestamp = new Date(expiresAt).getTime();

    return (
        !Number.isFinite(timestamp) ||
        timestamp <= Date.now()
    );
}

module.exports = {
    generateRefreshToken,
    hashToken,
    generateTokenId,
    extractBearerToken,
    parseTokenDuration,
    getTokenExpiry,
    buildAccessTokenPayload,
    isTokenExpired
};