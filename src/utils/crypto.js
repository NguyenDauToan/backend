'use strict';

const {
    randomBytes,
    randomInt,
    randomUUID,
    createHash,
    createHmac,
    timingSafeEqual
} = require('node:crypto');

function generateRandomHex(bytes = 32) {
    if (
        !Number.isInteger(bytes) ||
        bytes < 16 ||
        bytes > 1024
    ) {
        throw new RangeError('Invalid random size');
    }

    return randomBytes(bytes).toString('hex');
}

function generateUUID() {
    return randomUUID();
}

function generateOTP(length = 6) {
    if (
        !Number.isInteger(length) ||
        length < 4 ||
        length > 8
    ) {
        throw new RangeError('Invalid OTP length');
    }

    return randomInt(0, 10 ** length)
        .toString()
        .padStart(length, '0');
}

function sha256(value) {
    return createHash('sha256')
        .update(value)
        .digest('hex');
}

function sha512(value) {
    return createHash('sha512')
        .update(value)
        .digest('hex');
}

function hmacSHA256(value, secret) {
    return createHmac('sha256', secret)
        .update(value)
        .digest('hex');
}

function safeCompare(first, second) {
    if (
        typeof first !== 'string' ||
        typeof second !== 'string'
    ) {
        return false;
    }

    const firstBuffer = Buffer.from(first);
    const secondBuffer = Buffer.from(second);

    if (firstBuffer.length !== secondBuffer.length) {
        return false;
    }

    return timingSafeEqual(
        firstBuffer,
        secondBuffer
    );
}

module.exports = {
    generateRandomHex,
    generateUUID,
    generateOTP,
    sha256,
    sha512,
    hmacSHA256,
    safeCompare
};