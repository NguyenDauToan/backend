const env = require('./env');

const isProduction =
    env.NODE_ENV === 'production';

const securityConfig = {
    helmet: {
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'none'"],

                frameAncestors: ["'none'"],

                baseUri: ["'none'"],

                formAction: ["'none'"]
            }
        },

        crossOriginResourcePolicy: {
            policy: 'same-origin'
        },

        frameguard: {
            action: 'deny'
        },

        hidePoweredBy: true,

        noSniff: true,

        referrerPolicy: {
            policy: 'no-referrer'
        },

        hsts: isProduction
            ? {
                maxAge: 31536000,
                includeSubDomains: true
            }
            : false
    },

    password: {
        minLength: 8,

        maxLength: 128,

        argon2: {
            memoryCost: 19456,

            timeCost: 2,

            parallelism: 1
        }
    }
};

module.exports = securityConfig;
