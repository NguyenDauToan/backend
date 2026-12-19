
'use strict';

const {
    User,
    RefreshToken
} = require('../models');

const {
    ROLES,
    WEB_ROLES,
    MOBILE_ROLES,
    CLIENT_TYPES,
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

// ==========================================
// AUTHENTICATION CONSTANTS
// ==========================================

const VALID_ROLES = new Set(
    Object.values(ROLES)
);

const VALID_CLIENT_TYPES = new Set(
    Object.values(CLIENT_TYPES)
);

const WEB_ROLE_SET = new Set(
    WEB_ROLES
);

const MOBILE_ROLE_SET = new Set(
    MOBILE_ROLES
);

// ==========================================
// VALIDATE ACCESS TOKEN PAYLOAD
// ==========================================

function validateAccessTokenPayload(payload) {

    if (

        !payload ||

        payload.type !== 'access' ||

        !isValidObjectId(payload.sub) ||

        !isValidObjectId(payload.sid) ||

        !Number.isFinite(payload.iat)

    ) {

        throw new UnauthorizedError(

            'Token không hợp lệ',

            ERROR_CODES.TOKEN_INVALID
        );
    }

    if (
        !VALID_CLIENT_TYPES.has(
            payload.clientType
        )
    ) {

        throw new UnauthorizedError(

            'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại',

            ERROR_CODES.CLIENT_TYPE_INVALID
        );
    }
}

// ==========================================
// VALIDATE ACCOUNT
// ==========================================

function validateAccount(user) {

    if (!user) {

        throw new UnauthorizedError(

            'Tài khoản không tồn tại',

            ERROR_CODES.USER_NOT_FOUND
        );
    }

    if (
        user.status === USER_STATUS.BLOCKED
    ) {

        throw new ForbiddenError(

            'Tài khoản đã bị khóa',

            ERROR_CODES.USER_BLOCKED
        );
    }

    if (
        user.status !== USER_STATUS.ACTIVE
    ) {

        throw new ForbiddenError(

            'Tài khoản không hoạt động',

            ERROR_CODES.USER_INACTIVE
        );
    }

    if (
        !VALID_ROLES.has(user.role)
    ) {

        throw new ForbiddenError(

            'Vai trò tài khoản không hợp lệ',

            ERROR_CODES.PERMISSION_DENIED
        );
    }
}

// ==========================================
// VALIDATE SESSION
// ==========================================

function validateSession(session, payload) {

    if (!session) {

        throw new UnauthorizedError(

            'Phiên đăng nhập không còn hiệu lực',

            ERROR_CODES.SESSION_REVOKED
        );
    }

    if (

        !VALID_CLIENT_TYPES.has(
            session.clientType
        ) ||

        session.clientType !== payload.clientType

    ) {

        throw new UnauthorizedError(

            'Loại ứng dụng không khớp với phiên đăng nhập',

            ERROR_CODES.SESSION_CLIENT_MISMATCH
        );
    }
}

// ==========================================
// VALIDATE CLIENT ACCESS
// ==========================================

function validateClientAccess(role, clientType) {

    let allowed = false;

    if (
        clientType === CLIENT_TYPES.WEB
    ) {

        allowed = WEB_ROLE_SET.has(role);

    } else if (
        clientType === CLIENT_TYPES.MOBILE
    ) {

        allowed = MOBILE_ROLE_SET.has(role);
    }

    if (!allowed) {

        throw new ForbiddenError(

            'Tài khoản không có quyền truy cập ứng dụng này',

            ERROR_CODES.CLIENT_ACCESS_DENIED
        );
    }
}

// ==========================================
// VALIDATE TOKEN ROLE
// ==========================================

function validateTokenRole(user, payload) {

    if (
        user.role !== payload.role
    ) {

        throw new UnauthorizedError(

            'Quyền tài khoản đã thay đổi. Vui lòng đăng nhập lại',

            ERROR_CODES.SESSION_REVOKED
        );
    }
}

// ==========================================
// VALIDATE PASSWORD CHANGED
// ==========================================

function validatePasswordChanged(user, payload) {

    if (!user.passwordChangedAt) {

        return;
    }

    const changedAt = Math.floor(

        new Date(
            user.passwordChangedAt
        ).getTime() / 1000
    );

    if (

        !Number.isFinite(changedAt) ||

        payload.iat < changedAt

    ) {

        throw new UnauthorizedError(

            'Mật khẩu đã thay đổi. Vui lòng đăng nhập lại',

            ERROR_CODES.SESSION_REVOKED
        );
    }
}

// ==========================================
// AUTHENTICATE
// ==========================================

async function authenticate(request, reply) {

    // ======================================
    // VERIFY JWT
    // ======================================

    await request.jwtVerify();

    const payload = request.user;

    validateAccessTokenPayload(payload);

    // ======================================
    // LOAD ACCOUNT AND SESSION
    // ======================================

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
            .select(
                '_id userId clientType expiresAt'
            )
            .lean()
            .exec()
    ]);

    // ======================================
    // VALIDATE ACCOUNT
    // ======================================

    validateAccount(user);

    // ======================================
    // VALIDATE SESSION
    // ======================================

    validateSession(
        session,
        payload
    );

    // ======================================
    // VALIDATE CLIENT ACCESS
    // ======================================

    validateClientAccess(

        user.role,

        session.clientType
    );

    // ======================================
    // VALIDATE CURRENT ROLE
    // ======================================

    validateTokenRole(

        user,

        payload
    );

    // ======================================
    // VALIDATE PASSWORD CHANGED
    // ======================================

    validatePasswordChanged(

        user,

        payload
    );

    // ======================================
    // AUTHENTICATED REQUEST USER
    // ======================================

    request.user = {

        id: String(user._id),

        fullName: user.fullName,

        email: user.email,

        role: user.role,

        status: user.status,

        clientType: session.clientType,

        sessionId: String(session._id)
    };
}

// ==========================================
// OPTIONAL AUTHENTICATION
// ==========================================

async function optionalAuth(request, reply) {

    if (
        !request.headers.authorization
    ) {

        request.user = null;

        return;
    }

    await authenticate(
        request,
        reply
    );
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {

    authenticate,

    optionalAuth
};
