'use strict';

const producer = require('./producer');

const notification = require('./notification');

const order = require('./order');

module.exports = {
    ...producer,

    notification,

    order
};