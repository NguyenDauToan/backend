
'use strict';

const {
    initializeSocketServer,
    shutdownSocketServer
} = require('./server');

const emitter = require('./emitter');

const rooms = require('./rooms');

const auth = require('./auth');

module.exports = {

    initializeSocketServer,

    shutdownSocketServer,

    ...emitter,

    rooms,

    auth
};
