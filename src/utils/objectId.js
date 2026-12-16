'use strict';

const mongoose = require('mongoose');

function isValidObjectId(value) {
    if (value instanceof mongoose.Types.ObjectId) {
        return true;
    }

    return (
        typeof value === 'string' &&
        /^[a-fA-F0-9]{24}$/.test(value)
    );
}

function toObjectId(value) {
    if (!isValidObjectId(value)) {
        throw new Error('Invalid MongoDB ObjectId');
    }

    if (value instanceof mongoose.Types.ObjectId) {
        return value;
    }

    return new mongoose.Types.ObjectId(value);
}

function generateObjectId() {
    return new mongoose.Types.ObjectId();
}

function isSameObjectId(first, second) {
    if (
        !isValidObjectId(first) ||
        !isValidObjectId(second)
    ) {
        return false;
    }

    return toObjectId(first).equals(
        toObjectId(second)
    );
}

function toObjectIdArray(values) {
    if (!Array.isArray(values)) {
        throw new Error('Invalid ObjectId array');
    }

    return values.map(toObjectId);
}

module.exports = {
    isValidObjectId,
    toObjectId,
    generateObjectId,
    isSameObjectId,
    toObjectIdArray
};