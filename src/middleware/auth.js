'use strict';

const {
    User,
    RefreshToken
} = require('../models');

const {
    ROLES,
    USER_STATUS,
    ERROR_CODES
} = require('../constants');

const {
    UnauthorizedError,
    ForbiddenError
} = require('../errors');

const {
    isValidObjectId
} = require('../utils/objectId');

async function authenticate(request, reply) {
    // Xác minh chữ ký và thời hạn JWT
    await request.jwtVerify();

    const payload = request.user;

    if (
        !payload ||
        payload.type !== 'access' ||
        !isValidObjectId(payload.sub) ||
        !isValidObjectId(payload.sid)
    ) {
        throw new UnauthorizedError(
            'Token không hợp lệ',
            ERROR_CODES.TOKEN_INVALID
        );
    }

    // Kiểm tra tài khoản và phiên đăng nhập song song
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
                $gt: new Date()
            }
        })
            .select('_id userId expiresAt')
            .lean()
            .exec()
    ]);

    if (!user) {
        throw new UnauthorizedError(
            'Tài khoản không tồn tại',
            ERROR_CODES.USER_NOT_FOUND
        );
    }

    if (user.status === USER_STATUS.BLOCKED) {
        throw new ForbiddenError(
            'Tài khoản đã bị khóa',
            ERROR_CODES.USER_BLOCKED
        );
    }

    if (user.status !== USER_STATUS.ACTIVE) {
        throw new ForbiddenError(
            'Tài khoản không hoạt động',
            ERROR_CODES.USER_INACTIVE
        );
    }

    if (!session) {
        throw new UnauthorizedError(
            'Phiên đăng nhập không còn hiệu lực',
            ERROR_CODES.SESSION_REVOKED
        );
    }

    if (!Object.values(ROLES).includes(user.role)) {
        throw new ForbiddenError(
            'Vai trò tài khoản không hợp lệ',
            ERROR_CODES.PERMISSION_DENIED
        );
    }

    // Vô hiệu hóa token được cấp trước khi đổi mật khẩu
    if (user.passwordChangedAt) {
        const changedAt = Math.floor(
            new Date(user.passwordChangedAt).getTime() / 1000
        );

        if (
            !Number.isFinite(payload.iat) ||
            payload.iat < changedAt
        ) {
            throw new UnauthorizedError(
                'Vui lòng đăng nhập lại',
                ERROR_CODES.SESSION_REVOKED
            );
        }
    }

    // Sử dụng role hiện tại trong database
    request.user = {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        sessionId: String(session._id)
    };
}

async function optionalAuth(request, reply) {
    if (!request.headers.authorization) {
        request.user = null;
        return;
    }

    await authenticate(request, reply);
}

module.exports = {
    authenticate,
    optionalAuth
};