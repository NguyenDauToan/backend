'use strict';

const argon2 = require('argon2');

const PASSWORD_POLICY = Object.freeze({
    minLength: 8,
    maxLength: 128,
    maxBytes: 512
});

const ARGON_OPTIONS = Object.freeze({
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
    hashLength: 32
});

function validatePassword(password) {
    if (typeof password !== 'string') {
        return {
            valid: false,
            message: 'Mật khẩu không hợp lệ'
        };
    }

    if (password.length < PASSWORD_POLICY.minLength) {
        return {
            valid: false,
            message: 'Mật khẩu phải có ít nhất 8 ký tự'
        };
    }

    if (
        password.length > PASSWORD_POLICY.maxLength ||
        Buffer.byteLength(password, 'utf8') >
            PASSWORD_POLICY.maxBytes
    ) {
        return {
            valid: false,
            message: 'Mật khẩu vượt quá độ dài cho phép'
        };
    }

    return {
        valid: true,
        message: null
    };
}

async function hashPassword(password) {
    const validation = validatePassword(password);

    if (!validation.valid) {
        throw new Error(validation.message);
    }

    return argon2.hash(
        password,
        ARGON_OPTIONS
    );
}

async function verifyPassword(password, passwordHash) {
    if (
        typeof password !== 'string' ||
        typeof passwordHash !== 'string' ||
        Buffer.byteLength(password, 'utf8') >
            PASSWORD_POLICY.maxBytes
    ) {
        return false;
    }

    return argon2.verify(
        passwordHash,
        password
    );
}

function needsPasswordRehash(passwordHash) {
    return argon2.needsRehash(
        passwordHash,
        ARGON_OPTIONS
    );
}

module.exports = {
    PASSWORD_POLICY,
    validatePassword,
    hashPassword,
    verifyPassword,
    needsPasswordRehash
};