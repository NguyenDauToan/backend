
'use strict';

const fastifyCors = require('@fastify/cors');

const config = require('../config');

async function registerCors(app) {

    await app.register(
        fastifyCors,
        config.cors
    );

    app.log.info(
        'CORS plugin registered'
    );
}

module.exports = registerCors;
