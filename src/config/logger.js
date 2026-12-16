const env = require('./env');

const isDevelopment =
    env.NODE_ENV === 'development';

const loggerConfig = {
    level: env.LOG_LEVEL,

    base: {
        service: env.APP_NAME,

        environment: env.NODE_ENV,

        version: env.APP_VERSION
    },

    redact: {
        paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'res.headers["set-cookie"]',
            'password',
            'passwordHash',
            'accessToken',
            'refreshToken',
            'token',
            'body.password',
            'body.passwordHash',
            'body.refreshToken',
            'body.accessToken',
            'req.body.password',
            'req.body.refreshToken',
            'req.body.accessToken'
        ],

        censor: '[REDACTED]'
    },

    ...(isDevelopment && {
        transport: {
            target: 'pino-pretty',

            options: {
                colorize: true,

                translateTime: 'SYS:standard',

                ignore: 'pid,hostname'
            }
        }
    })
};

module.exports = loggerConfig;
