
'use strict';

const authService = require('../services/auth');

const response = require('../utils/response');

const {
    SUCCESS_MESSAGES
} = require('../constants');

class AuthController {

    // ==========================================
    // REQUEST CONTEXT
    // ==========================================

    getContext(request) {

        return {

            ipAddress: request.ip,

            userAgent:
                request.headers['user-agent'] || null,

            clientType:
                request.body?.clientType || null,

            deviceId:
                request.body?.device?.deviceId ||
                request.headers['x-device-id'] ||
                null,

            deviceName:
                request.body?.device?.deviceName ||
                null
        };
    }

    // ==========================================
    // ACCESS TOKEN SIGNER
    // ==========================================

    getTokenSigner(request) {

        return payload =>
            request.server.jwt.sign(payload);
    }

    // ==========================================
    // REGISTER CUSTOMER
    // ==========================================

    async register(request, reply) {

        const result = await authService.register(

            request.body,

            this.getContext(request),

            this.getTokenSigner(request)
        );

        return response.created(

            reply,

            result,

            SUCCESS_MESSAGES.REGISTER_SUCCESS
        );
    }

    // ==========================================
    // LOGIN
    // ==========================================

    async login(request, reply) {

        const result = await authService.login(

            request.body,

            this.getContext(request),

            this.getTokenSigner(request)
        );

        return response.success(

            reply,

            result,

            SUCCESS_MESSAGES.LOGIN_SUCCESS
        );
    }

    // ==========================================
    // GOOGLE LOGIN
    // ==========================================

    async loginWithGoogle(request, reply) {

        const result =
            await authService.loginWithGoogle(

                request.body,

                this.getContext(request),

                this.getTokenSigner(request)
            );

        return response.success(

            reply,

            result,

            SUCCESS_MESSAGES.LOGIN_SUCCESS
        );
    }

    // ==========================================
    // REFRESH TOKEN
    // ==========================================

    async refresh(request, reply) {

        const result = await authService.refresh(

            request.body.refreshToken,

            this.getContext(request),

            this.getTokenSigner(request)
        );

        return response.success(

            reply,

            result,

            SUCCESS_MESSAGES.TOKEN_REFRESHED
        );
    }

    // ==========================================
    // LOGOUT CURRENT DEVICE
    // ==========================================

    async logout(request, reply) {

        await authService.logout(

            request.user.id,

            request.user.sessionId
        );

        return response.success(

            reply,

            null,

            SUCCESS_MESSAGES.LOGOUT_SUCCESS
        );
    }

    // ==========================================
    // LOGOUT ALL DEVICES
    // ==========================================

    async logoutAll(request, reply) {

        await authService.logoutAll(

            request.user.id
        );

        return response.success(

            reply,

            null,

            'Đã đăng xuất khỏi tất cả thiết bị'
        );
    }

    // ==========================================
    // CHANGE PASSWORD
    // ==========================================

    async changePassword(request, reply) {

        await authService.changePassword(

            request.user.id,

            request.body
        );

        return response.success(

            reply,

            null,

            SUCCESS_MESSAGES.PASSWORD_CHANGED
        );
    }

    // ==========================================
    // GET CURRENT USER
    // ==========================================

    async getMe(request, reply) {

        const user = await authService.getProfile(

            request.user.id
        );

        return response.success(

            reply,

            user
        );
    }
}

// ==========================================
// CONTROLLER INSTANCE
// ==========================================

const controller = new AuthController();

// ==========================================
// EXPORTS
// ==========================================

module.exports = {

    register:
        controller.register.bind(controller),

    login:
        controller.login.bind(controller),

    loginWithGoogle:
        controller.loginWithGoogle.bind(controller),

    refresh:
        controller.refresh.bind(controller),

    logout:
        controller.logout.bind(controller),

    logoutAll:
        controller.logoutAll.bind(controller),

    changePassword:
        controller.changePassword.bind(controller),

    getMe:
        controller.getMe.bind(controller)
};
