
'use strict';

const fastifyJwt = require('@fastify/jwt');

const config = require('../config');

async function registerJwt(app) {

    const accessConfig = config.jwt.access;

    if (
        !accessConfig ||
        typeof accessConfig.secret !== 'string' ||
        accessConfig.secret.length < 32
    ) {
        throw new Error(
            'JWT access secret is invalid'
        );
    }

    await app.register(fastifyJwt, {

        secret: accessConfig.secret,

        sign: {
            ...accessConfig.sign
        },

        verify: {
            ...accessConfig.verify
        }

    });

    app.log.info(
        'JWT plugin registered'
    );
}

module.exports = registerJwt;
