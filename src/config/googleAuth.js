'use strict';

const env = require('./env');

module.exports = Object.freeze({
    enabled: env.GOOGLE_AUTH_ENABLED,

    clientId: env.GOOGLE_AUTH_CLIENT_ID,

    allowedIssuers: Object.freeze([
        'accounts.google.com',

        'https://accounts.google.com'
    ]),

    requireVerifiedEmail: true,

    defaultRole: 'CUSTOMER'
});