'use strict';

function normalizePhone(phone) {
    if (typeof phone !== 'string') {
        throw new TypeError('Invalid phone number');
    }

    let value = phone
        .trim()
        .replace(/[\s().-]/g, '');

    if (value.startsWith('+84')) {
        value = `0${value.slice(3)}`;
    } else if (value.startsWith('0084')) {
        value = `0${value.slice(4)}`;
    } else if (value.startsWith('84')) {
        value = `0${value.slice(2)}`;
    }

    if (!/^0[35789]\d{8}$/.test(value)) {
        throw new Error('Invalid Vietnamese mobile number');
    }

    return value;
}

function isValidPhone(phone) {
    try {
        normalizePhone(phone);
        return true;
    } catch {
        return false;
    }
}

function toInternationalPhone(phone) {
    const normalized = normalizePhone(phone);

    return `+84${normalized.slice(1)}`;
}

function maskPhone(phone) {
    const normalized = normalizePhone(phone);

    return (
        normalized.slice(0, 3) +
        '****' +
        normalized.slice(-3)
    );
}

module.exports = {
    normalizePhone,
    isValidPhone,
    toInternationalPhone,
    maskPhone
};