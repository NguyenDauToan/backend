'use strict';

const { randomBytes } = require('node:crypto');

const { getVietnamDateKey } = require('./date');

function generateCode(prefix) {
    if (
        typeof prefix !== 'string' ||
        !/^[A-Z]{2,8}$/.test(prefix)
    ) {
        throw new Error('Invalid code prefix');
    }

    const date = getVietnamDateKey()
        .replace(/-/g, '');

    const random = randomBytes(8)
        .toString('hex')
        .toUpperCase();

    return `${prefix}-${date}-${random}`;
}

function generateOrderCode() {
    return generateCode('ORD');
}

function generatePaymentCode() {
    return generateCode('PAY');
}

function generateTicketCode() {
    return generateCode('TKT');
}

function generateTrackingCode() {
    return generateCode('SHP');
}

function generateStoreCode() {
    return generateCode('STR');
}

function generateSKU() {
    return generateCode('SKU');
}

module.exports = {
    generateCode,
    generateOrderCode,
    generatePaymentCode,
    generateTicketCode,
    generateTrackingCode,
    generateStoreCode,
    generateSKU
};