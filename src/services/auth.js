'use strict';

const mongoose = require('mongoose');

const {
    OAuth2Client
} = require('google-auth-library');

const env = require('../config/env');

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
    BadRequestError,
    UnauthorizedError,
    ForbiddenError,
    ConflictError,
    NotFoundError,
    ServiceUnavailableError
} = require('../errors');

const {
    hashPassword,
    verifyPassword,
    validatePassword
} = require('../utils/password');

const {
    generateRefreshToken,
    hashToken,
    getTokenExpiry,
    buildAccessTokenPayload
} = require('../utils/token');

const {
    normalizeEmail
} = require('../utils/sanitize');

const {
    normalizePhone
} = require('../utils/phone');

const googleClient = new OAuth2Client(
    env.GOOGLE_AUTH_CLIENT_ID
);

const PUBLIC_USER_FIELDS = [
    '_id',
    'fullName',
    'email',
    'phone',
    'avatar',
    'gender',
    'dateOfBirth',
    'role',
    'status',
    'isEmailVerified',
    'isPhoneVerified',
    'lastLoginAt',
    'createdAt',
    'updatedAt'
].join(' ');

const DUMMY_PASSWORD_HASH = hashPassword(
    generateRefreshToken()
);

class AuthService {

    // ==========================
    // HELPERS
    // ==========================

    sanitizeUser(user) {
        return {
            id: String(user._id),

            fullName: user.fullName,

            email: user.email,

            phone: user.phone || null,

            avatar: user.avatar || null,

            role: user.role,

            status: user.status,

            isEmailVerified:
                user.isEmailVerified === true,

            isPhoneVerified:
                user.isPhoneVerified === true,

            createdAt: user.createdAt,

            updatedAt: user.updatedAt
        };
    }

    assertActiveUser(user) {
        if (!user || user.deletedAt) {
            throw new UnauthorizedError(
                'Tài khoản không hợp lệ',
                ERROR_CODES.INVALID_CREDENTIALS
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
                'Tài khoản chưa hoạt động',
                ERROR_CODES.USER_INACTIVE
            );
        }
    }

    assertPassword(password) {
        const result = validatePassword(password);

        if (!result.valid) {
            throw new BadRequestError(
                result.message ||
                'Mật khẩu không hợp lệ',
                ERROR_CODES.INVALID_PASSWORD
            );
        }
    }

    assertTokenSigner(signAccessToken) {
        if (typeof signAccessToken !== 'function') {
            throw new TypeError(
                'Access token signer is required'
            );
        }
    }

    buildSessionData(
        userId,
        rawToken,
        context = {}
    ) {
        return {
            userId,

            tokenHash: hashToken(rawToken),

            deviceId: context.deviceId
                ? String(context.deviceId)
                    .slice(0, 200)
                : undefined,

            deviceName: context.deviceName
                ? String(context.deviceName)
                    .slice(0, 200)
                : undefined,

            ipAddress: context.ipAddress
                ? String(context.ipAddress)
                    .slice(0, 100)
                : undefined,

            userAgent: context.userAgent
                ? String(context.userAgent)
                    .slice(0, 500)
                : undefined,

            expiresAt: getTokenExpiry(
                env.JWT_REFRESH_EXPIRES_IN
            ),

            revokedAt: null,

            lastUsedAt: new Date()
        };
    }

    // ==========================
    // CREATE SESSION
    // ==========================

    async createSession(
        user,
        context = {},
        signAccessToken,
        session = null
    ) {
        this.assertActiveUser(user);

        this.assertTokenSigner(signAccessToken);

        const refreshToken =
            generateRefreshToken();

        const tokenDocument = new RefreshToken(
            this.buildSessionData(
                user._id,
                refreshToken,
                context
            )
        );

        const payload = buildAccessTokenPayload(
            user,
            tokenDocument._id
        );

        const accessToken =
            await signAccessToken(payload);

        await tokenDocument.save({
            session
        });

        return {
            user: this.sanitizeUser(user),

            accessToken,

            refreshToken,

            tokenType: 'Bearer',

            expiresIn:
                env.JWT_ACCESS_EXPIRES_IN,

            refreshExpiresAt:
                tokenDocument.expiresAt,

            sessionId:
                String(tokenDocument._id)
        };
    }

    // ==========================
    // REGISTER
    // ==========================

    async register(
        data,
        context = {},
        signAccessToken
    ) {
        this.assertTokenSigner(signAccessToken);

        this.assertPassword(data.password);

        const email = normalizeEmail(data.email);

        const phone = data.phone
            ? normalizePhone(data.phone)
            : undefined;

        const passwordHash = await hashPassword(
            data.password
        );

        try {
            return await mongoose.connection.transaction(
                async session => {
                    const existingUser =
                        await User.findOne({
                            email
                        })
                            .select('_id')
                            .session(session)
                            .lean()
                            .exec();

                    if (existingUser) {
                        throw new ConflictError(
                            'Email đã được sử dụng',
                            ERROR_CODES.EMAIL_ALREADY_EXISTS
                        );
                    }

                    if (phone) {
                        const existingPhone =
                            await User.exists({
                                phone
                            }).session(session);

                        if (existingPhone) {
                            throw new ConflictError(
                                'Số điện thoại đã được sử dụng',
                                ERROR_CODES.PHONE_ALREADY_EXISTS
                            );
                        }
                    }

                    const user = new User({
                        fullName: data.fullName,

                        email,

                        phone,

                        passwordHash,

                        role: ROLES.CUSTOMER,

                        status: USER_STATUS.ACTIVE,

                        isEmailVerified: false,

                        isPhoneVerified: false,

                        lastLoginAt: new Date()
                    });

                    await user.save({ session });

                    return this.createSession(
                        user,
                        context,
                        signAccessToken,
                        session
                    );
                }
            );
        } catch (error) {
            if (error.code === 11000) {
                if (error.keyPattern?.phone) {
                    throw new ConflictError(
                        'Số điện thoại đã được sử dụng',
                        ERROR_CODES.PHONE_ALREADY_EXISTS
                    );
                }

                throw new ConflictError(
                    'Email đã được sử dụng',
                    ERROR_CODES.EMAIL_ALREADY_EXISTS
                );
            }

            throw error;
        }
    }

    // ==========================
    // EMAIL LOGIN
    // ==========================

    async login(
        data,
        context = {},
        signAccessToken
    ) {
        this.assertTokenSigner(signAccessToken);

        const email = normalizeEmail(data.email);

        const user = await User.findOne({
            email,

            deletedAt: null
        })
            .select('+passwordHash')
            .exec();

        const passwordHash =
            user?.passwordHash ||
            await DUMMY_PASSWORD_HASH;

        const passwordValid =
            await verifyPassword(
                data.password,
                passwordHash
            );

        if (
            !user ||
            !user.passwordHash ||
            !passwordValid
        ) {
            throw new UnauthorizedError(
                'Email hoặc mật khẩu không chính xác',
                ERROR_CODES.INVALID_CREDENTIALS
            );
        }

        this.assertActiveUser(user);

        return mongoose.connection.transaction(
            async session => {
                const updatedUser =
                    await User.findOneAndUpdate(
                        {
                            _id: user._id,

                            passwordHash:
                                user.passwordHash,

                            status: USER_STATUS.ACTIVE,

                            deletedAt: null
                        },
                        {
                            $set: {
                                lastLoginAt: new Date()
                            }
                        },
                        {
                            new: true,

                            session
                        }
                    ).exec();

                this.assertActiveUser(updatedUser);

                return this.createSession(
                    updatedUser,
                    context,
                    signAccessToken,
                    session
                );
            }
        );
    }

    // ==========================
    // VERIFY GOOGLE ID TOKEN
    // ==========================

    async verifyGoogleToken(idToken) {
        if (!env.GOOGLE_AUTH_ENABLED) {
            throw new ServiceUnavailableError(
                'Đăng nhập Google chưa được bật'
            );
        }

        if (
            typeof idToken !== 'string' ||
            !idToken ||
            idToken.length > 16384
        ) {
            throw new BadRequestError(
                'Google ID Token không hợp lệ'
            );
        }

        let ticket;

        try {
            ticket = await googleClient.verifyIdToken({
                idToken,

                audience:
                    env.GOOGLE_AUTH_CLIENT_ID
            });
        } catch {
            throw new UnauthorizedError(
                'Google ID Token không hợp lệ hoặc đã hết hạn',
                ERROR_CODES.TOKEN_INVALID
            );
        }

        const payload = ticket.getPayload();

        if (
            !payload ||
            !payload.sub ||
            !payload.email ||
            payload.email_verified !== true
        ) {
            throw new UnauthorizedError(
                'Tài khoản Google chưa được xác thực',
                ERROR_CODES.INVALID_CREDENTIALS
            );
        }

        return {
            googleId: payload.sub,

            email: normalizeEmail(payload.email),

            fullName: String(
                payload.name || 'Google User'
            ).slice(0, 100),

            hostedDomain: payload.hd || null
        };
    }

    // ==========================
    // GOOGLE LOGIN
    // ==========================

    async loginWithGoogle(
        data,
        context = {},
        signAccessToken
    ) {
        this.assertTokenSigner(signAccessToken);

        const googleUser =
            await this.verifyGoogleToken(
                data.idToken
            );

        try {
            return await mongoose.connection.transaction(
                async session => {
                    let user = await User.findOne({
                        googleId: googleUser.googleId
                    })
                        .select('+googleId +passwordHash')
                        .session(session)
                        .exec();
                    if (!user) {
                        const existingUser =
                            await User.findOne({
                                email: googleUser.email
                            })
                                .select('_id')
                                .session(session)
                                .lean()
                                .exec();

                        if (existingUser) {
                            throw new ConflictError(
                                'Email đã có tài khoản. ' +
                                'Vui lòng đăng nhập bằng phương thức cũ ' +
                                'để liên kết Google.'
                            );
                        }

                        const authoritativeEmail =
                            googleUser.email.endsWith(
                                '@gmail.com'
                            ) ||
                            Boolean(
                                googleUser.hostedDomain
                            );

                        user = new User({
                            fullName: googleUser.fullName,

                            email: googleUser.email,

                            googleId: googleUser.googleId,

                            authProviders: ['GOOGLE'],

                            googleLinkedAt: new Date(),

                            role: ROLES.CUSTOMER,

                            status: USER_STATUS.ACTIVE,

                            isEmailVerified: authoritativeEmail,

                            isPhoneVerified: false,

                            lastLoginAt: new Date()
                        });
                    } else {
                        this.assertActiveUser(user);

                        if (
                            user.role !== ROLES.CUSTOMER ||
                            !user.authProviders?.includes('GOOGLE')
                        ) {
                            throw new ForbiddenError(
                                'Tài khoản không được phép đăng nhập bằng Google'
                            );
                        }

                        user.lastLoginAt = new Date();
                    }

                    await user.save({ session });

                    return this.createSession(
                        user,
                        context,
                        signAccessToken,
                        session
                    );
                }
            );
        } catch (error) {
            if (error.code === 11000) {
                throw new ConflictError(
                    'Tài khoản đã tồn tại. ' +
                    'Vui lòng thử đăng nhập lại.'
                );
            }

            throw error;
        }
    }

    // ==========================
    // REFRESH TOKEN ROTATION
    // ==========================

    async refresh(
        rawRefreshToken,
        context = {},
        signAccessToken
    ) {
        this.assertTokenSigner(signAccessToken);

        if (
            typeof rawRefreshToken !== 'string' ||
            !/^[A-Za-z0-9_-]{86}$/.test(
                rawRefreshToken
            )
        ) {
            throw new UnauthorizedError(
                'Refresh Token không hợp lệ',
                ERROR_CODES.REFRESH_TOKEN_INVALID
            );
        }

        const oldTokenHash =
            hashToken(rawRefreshToken);

        return mongoose.connection.transaction(
            async session => {
                const oldSession =
                    await RefreshToken.findOne({
                        tokenHash: oldTokenHash
                    })
                        .session(session)
                        .exec();

                if (!oldSession) {
                    throw new UnauthorizedError(
                        'Refresh Token không hợp lệ',
                        ERROR_CODES.REFRESH_TOKEN_INVALID
                    );
                }

                if (oldSession.revokedAt) {
                    throw new UnauthorizedError(
                        'Phiên đăng nhập đã bị thu hồi',
                        ERROR_CODES.SESSION_REVOKED
                    );
                }

                if (
                    oldSession.expiresAt.getTime() <=
                    Date.now()
                ) {
                    throw new UnauthorizedError(
                        'Phiên đăng nhập đã hết hạn',
                        ERROR_CODES.REFRESH_TOKEN_EXPIRED
                    );
                }

                const user = await User.findOne({
                    _id: oldSession.userId,

                    deletedAt: null
                })
                    .session(session)
                    .exec();

                this.assertActiveUser(user);

                const newRefreshToken =
                    generateRefreshToken();

                const update =
                    await RefreshToken.updateOne(
                        {
                            _id: oldSession._id,

                            tokenHash: oldTokenHash,

                            revokedAt: null,

                            expiresAt: {
                                $gt: new Date()
                            }
                        },
                        {
                            $set: {
                                tokenHash: hashToken(
                                    newRefreshToken
                                ),

                                lastUsedAt: new Date()
                            }
                        },
                        {
                            session
                        }
                    ).exec();

                if (update.modifiedCount !== 1) {
                    throw new UnauthorizedError(
                        'Refresh Token đã được sử dụng',
                        ERROR_CODES.REFRESH_TOKEN_INVALID
                    );
                }

                const payload =
                    buildAccessTokenPayload(
                        user,
                        oldSession._id
                    );

                const accessToken =
                    await signAccessToken(payload);

                return {
                    user: this.sanitizeUser(user),

                    accessToken,

                    refreshToken: newRefreshToken,

                    tokenType: 'Bearer',

                    expiresIn:
                        env.JWT_ACCESS_EXPIRES_IN,

                    refreshExpiresAt:
                        oldSession.expiresAt,

                    sessionId:
                        String(oldSession._id)
                };
            }
        );
    }

    // ==========================
    // LOGOUT
    // ==========================

    async logout(
        userId,
        sessionId
    ) {
        await RefreshToken.updateOne(
            {
                _id: sessionId,

                userId,

                revokedAt: null
            },
            {
                $set: {
                    revokedAt: new Date()
                }
            }
        ).exec();

        return {
            loggedOut: true
        };
    }

    // ==========================
    // LOGOUT ALL DEVICES
    // ==========================

    async logoutAll(userId) {
        const result =
            await RefreshToken.updateMany(
                {
                    userId,

                    revokedAt: null
                },
                {
                    $set: {
                        revokedAt: new Date()
                    }
                }
            ).exec();

        return {
            loggedOut: true,

            revokedSessions:
                result.modifiedCount
        };
    }

    // ==========================
    // CHANGE PASSWORD
    // ==========================

    async changePassword(
        userId,
        data
    ) {
        this.assertPassword(data.newPassword);

        if (
            data.currentPassword ===
            data.newPassword
        ) {
            throw new BadRequestError(
                'Mật khẩu mới phải khác mật khẩu cũ'
            );
        }

        const user = await User.findOne({
            _id: userId,

            deletedAt: null
        })
            .select('+passwordHash')
            .exec();

        this.assertActiveUser(user);

        if (!user.passwordHash) {
            throw new BadRequestError(
                'Tài khoản chưa có mật khẩu'
            );
        }

        const valid = await verifyPassword(
            data.currentPassword,

            user.passwordHash
        );

        if (!valid) {
            throw new BadRequestError(
                'Mật khẩu hiện tại không chính xác',
                ERROR_CODES.INVALID_PASSWORD
            );
        }

        const newPasswordHash =
            await hashPassword(
                data.newPassword
            );

        await mongoose.connection.transaction(
            async session => {
                const result =
                    await User.updateOne(
                        {
                            _id: userId,

                            passwordHash:
                                user.passwordHash,

                            status: USER_STATUS.ACTIVE,

                            deletedAt: null
                        },
                        {
                            $set: {
                                passwordHash:
                                    newPasswordHash,

                                passwordChangedAt:
                                    new Date()
                            }
                        },
                        {
                            session,

                            runValidators: true
                        }
                    ).exec();

                if (result.modifiedCount !== 1) {
                    throw new ConflictError(
                        'Tài khoản đã thay đổi. ' +
                        'Vui lòng thử lại.'
                    );
                }

                await RefreshToken.updateMany(
                    {
                        userId,

                        revokedAt: null
                    },
                    {
                        $set: {
                            revokedAt: new Date()
                        }
                    },
                    {
                        session
                    }
                ).exec();
            }
        );

        return {
            passwordChanged: true,

            requireLogin: true
        };
    }

    // ==========================
    // GET PROFILE
    // ==========================

    async getProfile(userId) {
        const user = await User.findOne({
            _id: userId,

            deletedAt: null
        })
            .select(PUBLIC_USER_FIELDS)
            .lean()
            .exec();

        if (!user) {
            throw new NotFoundError(
                'Không tìm thấy tài khoản',
                ERROR_CODES.USER_NOT_FOUND
            );
        }

        this.assertActiveUser(user);

        return {
            ...this.sanitizeUser(user),

            gender: user.gender || null,

            dateOfBirth:
                user.dateOfBirth || null,

            lastLoginAt:
                user.lastLoginAt || null
        };
    }
}

module.exports = new AuthService();