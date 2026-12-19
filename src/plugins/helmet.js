
'use strict';

const fastifyHelmet = require('@fastify/helmet');

const config = require('../config');

async function registerHelmet(app) {

    await app.register(
        fastifyHelmet,
        config.security.helmet
    );

    app.log.info(
        'Helmet plugin registered'
    );
}

module.exports = registerHelmet;
