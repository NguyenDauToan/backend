
'use strict';

const controller = require('../controllers/auth');

const validator = require('../validators/auth');

const {
    authenticate,
    validateBody,
    authRateLimit,
    registerAccountRateLimit
} = require('../middleware');

async function authRoutes(app) {

    // ==========================
    // REGISTER
    // ==========================

    app.post('/auth/register', {
        config: {
            rateLimit: registerAccountRateLimit
        },

        preHandler: [
            validateBody(validator.registerSchema)
        ]
    }, controller.register);

    // ==========================
    // LOGIN
    // ==========================

    app.post('/auth/login', {
        config: {
            rateLimit: authRateLimit
        },

        preHandler: [
            validateBody(validator.loginSchema)
        ]
    }, controller.login);

    // ==========================
    // GOOGLE LOGIN
    // ==========================

    app.post('/auth/google', {
        config: {
            rateLimit: authRateLimit
        },

        preHandler: [
            validateBody(validator.googleLoginSchema)
        ]
    }, controller.loginWithGoogle);

    // ==========================
    // REFRESH TOKEN
    // ==========================

    app.post('/auth/refresh', {
        config: {
            rateLimit: authRateLimit
        },

        preHandler: [
            validateBody(validator.refreshTokenSchema)
        ]
    }, controller.refresh);

    // ==========================
    // LOGOUT
    // ==========================

    app.post('/auth/logout', {
        preHandler: [
            authenticate
        ]
    }, controller.logout);

    // ==========================
    // LOGOUT ALL DEVICES
    // ==========================

    app.post('/auth/logout-all', {
        preHandler: [
            authenticate
        ]
    }, controller.logoutAll);

    // ==========================
    // CHANGE PASSWORD
    // ==========================

    app.patch('/auth/change-password', {
        config: {
            rateLimit: authRateLimit
        },

        preHandler: [
            authenticate,

            validateBody(
                validator.changePasswordSchema
            )
        ]
    }, controller.changePassword);

    // ==========================
    // GET CURRENT USER
    // ==========================

    app.get('/auth/me', {
        preHandler: [
            authenticate
        ]
    }, controller.getMe);
}

module.exports = authRoutes;
