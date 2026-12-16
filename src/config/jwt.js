const env = require('./env');

const jwtConfig = {
    access: {
        secret: env.JWT_ACCESS_SECRET,

        sign: {
            algorithm: 'HS256',

            expiresIn: env.JWT_ACCESS_EXPIRES_IN,

            iss: env.JWT_ISSUER,

            aud: env.JWT_AUDIENCE
        },

        verify: {
            algorithms: ['HS256'],

            allowedIss: env.JWT_ISSUER,

            allowedAud: env.JWT_AUDIENCE
        }
    },

    refresh: {
        secret: env.JWT_REFRESH_SECRET,

        sign: {
            algorithm: 'HS256',

            expiresIn: env.JWT_REFRESH_EXPIRES_IN,

            iss: env.JWT_ISSUER,

            aud: env.JWT_AUDIENCE
        },

        verify: {
            algorithms: ['HS256'],

            allowedIss: env.JWT_ISSUER,

            allowedAud: env.JWT_AUDIENCE
        }
    },

    tokenType: 'Bearer'
};

module.exports = jwtConfig;
