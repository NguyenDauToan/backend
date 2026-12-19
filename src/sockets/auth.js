
'use strict';

const {
    User,
    RefreshToken
} = require('../models');

const {
    isValidObjectId
} = require('../utils/objectId');

const {
    extractBearerToken
} = require('../utils/token');

const {
    ERROR_CODES
} = require('../constants');

function createSocketError(code, message) {

    const error = new Error(message);

    error.data = {
        code
    };

    return error;
}

function extractSocketToken(socket) {

    const authToken =
        socket.handshake.auth?.token;

    if (
        typeof authToken === 'string' &&
        authToken.trim()
    ) {
        return authToken.trim();
    }

    return extractBearerToken(
        socket.handshake.headers.authorization
    );
}

async function verifySocketIdentity(app, token) {

    if (
        typeof token !== 'string' ||
        !token ||
        token.length > 8192
    ) {
        throw createSocketError(
            ERROR_CODES.UNAUTHORIZED,
            'Access token is required'
        );
    }

    let payload;

    try {

        payload = app.jwt.verify(token);

    } catch {

        throw createSocketError(
            ERROR_CODES.UNAUTHORIZED,
            'Access token is invalid or expired'
        );
    }

    if (
        payload.type !== 'access' ||
        !isValidObjectId(payload.sub) ||
        !isValidObjectId(payload.sid) ||
        !Number.isFinite(payload.exp) ||
        !Number.isFinite(payload.iat)
    ) {
        throw createSocketError(
            ERROR_CODES.UNAUTHORIZED,
            'Invalid access token payload'
        );
    }

    const now = new Date();

    const [user, session] = await Promise.all([

        User.findOne({
            _id: payload.sub,
            deletedAt: null
        })
            .select(
                '_id fullName email role status passwordChangedAt'
            )
            .lean()
            .exec(),

        RefreshToken.findOne({
            _id: payload.sid,
            userId: payload.sub,
            revokedAt: null,
            expiresAt: {
                $gt: now
            }
        })
            .select('_id expiresAt')
            .lean()
            .exec()
    ]);

    if (
        !user ||
        user.status !== 'ACTIVE' ||
        user.role !== payload.role ||
        !session
    ) {
        throw createSocketError(
            ERROR_CODES.UNAUTHORIZED,
            'Account or session is no longer valid'
        );
    }

    if (
        user.passwordChangedAt &&
        Math.floor(
            new Date(user.passwordChangedAt).getTime() / 1000
        ) > payload.iat
    ) {
        throw createSocketError(
            ERROR_CODES.UNAUTHORIZED,
            'Password has been changed'
        );
    }

    return {
        id: String(user._id),

        fullName: user.fullName,

        email: user.email,

        role: user.role,

        status: user.status,

        sessionId: String(session._id),

        expiresAt: Math.min(
            payload.exp * 1000,
            new Date(session.expiresAt).getTime()
        )
    };
}

function createSocketAuth(app) {

    return async function socketAuth(socket, next) {

        try {

            const token = extractSocketToken(socket);

            const identity = await verifySocketIdentity(
                app,
                token
            );

            socket.data.user = identity;

            next();

        } catch (error) {

            if (error.data?.code) {
                return next(error);
            }

            app.log.error(
                { err: error },
                'Socket authentication failed'
            );

            return next(
                createSocketError(
                    ERROR_CODES.UNAUTHORIZED,
                    'Socket authentication failed'
                )
            );
        }
    };
}

function bindSocketExpiration(socket) {

    const expiresAt = socket.data.user.expiresAt;

    const remaining = expiresAt - Date.now();

    if (remaining <= 0) {

        socket.disconnect();

        return;
    }

    const timer = setTimeout(() => {

        socket.emit('socket:error', {
            code: 'TOKEN_EXPIRED',
            message: 'Access token expired'
        });

        socket.disconnect();

    }, remaining);

    timer.unref?.();

    socket.once('disconnect', () => {
        clearTimeout(timer);
    });
}

function bindSocketSessionCheck(app, socket) {

    let checking = false;

    const interval = setInterval(async () => {

        if (
            checking ||
            !socket.connected
        ) {
            return;
        }

        checking = true;

        try {

            socket.data.user =
                await verifySocketIdentity(
                    app,
                    extractSocketToken(socket)
                );

        } catch {

            socket.emit('socket:error', {
                code: 'UNAUTHORIZED',
                message: 'Phiên đăng nhập không hợp lệ'
            });

            socket.disconnect();

        } finally {

            checking = false;
        }

    }, 60000 + Math.floor(Math.random() * 10000));

    interval.unref?.();

    socket.once('disconnect', () => {
        clearInterval(interval);
    });
}

module.exports = {
    createSocketError,
    extractSocketToken,
    verifySocketIdentity,
    createSocketAuth,
    bindSocketExpiration,
    bindSocketSessionCheck
};
