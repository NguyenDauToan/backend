'use strict';

const mongoose = require('mongoose');

const {
    OAuth2Client
} = require('google-auth-library');

const env = require('../config/env');

const {
    User,
    RefreshToken,
    ShipperProfile,
    Store
} = require('../models');

const {
    ROLES,
    USER_STATUS,
    ERROR_CODES,
    CLIENT_TYPES,
    WEB_ROLES,
    MOBILE_ROLES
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
const {
    disconnectUser,
    disconnectSession
} = require('../sockets/emitter');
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

    assertClientAccess(user, clientType) {

        if (
            !Object.values(CLIENT_TYPES)
                .includes(clientType)
        ) {
            throw new BadRequestError(
                'Loại ứng dụng không hợp lệ',
                ERROR_CODES.CLIENT_TYPE_INVALID
            );
        }

        const allowedRoles =
            clientType === CLIENT_TYPES.WEB
                ? WEB_ROLES
                : MOBILE_ROLES;

        if (!allowedRoles.includes(user.role)) {

            throw new ForbiddenError(
                'Tài khoản không được phép đăng nhập ứng dụng này',
                ERROR_CODES.CLIENT_ACCESS_DENIED
            );
        }
    }

    async getShipperIdentity(
        user,
        session = null
    ) {
        const profileQuery = ShipperProfile
            .findOne({
                userId: user._id
            })
            .select(
                '_id userId employeeCode storeId ' +
                'vehicleType licensePlate isOnline ' +
                'isAvailable activeDeliveryIds ' +
                'maxActiveDeliveries lastActiveAt'
            )
            .lean();

        if (session) {
            profileQuery.session(session);
        }
        const profile = await profileQuery.exec();
        if (!profile) {
            throw new ForbiddenError(
                'Không tìm thấy hồ sơ Shipper',
                ERROR_CODES.SHIPPER_PROFILE_NOT_FOUND
            );
        }
        const storeQuery = Store
            .findById(profile.storeId)
            .select('_id name storeCode isActive')
            .lean();

        if (session) {
            storeQuery.session(session);
        }
        const store = await storeQuery.exec();

        const activeDeliveryIds = (
            profile.activeDeliveryIds || []
        ).map(id => String(id));

        const activeDeliveryCount =
            activeDeliveryIds.length;

        const maxActiveDeliveries =
            profile.maxActiveDeliveries;

        if (
            !Number.isSafeInteger(maxActiveDeliveries) ||
            maxActiveDeliveries < 1 ||
            maxActiveDeliveries > 20
        ) {
            throw new Error(
                'Invalid shipper delivery capacity'
            );
        }

        const remainingCapacity = Math.max(
            0,
            maxActiveDeliveries - activeDeliveryCount
        );

        const storeIsActive = Boolean(
            store && store.isActive
        );
        if (
            !storeIsActive &&
            activeDeliveryCount === 0
        ) {
            throw new ForbiddenError(
                'Chi nhánh không hoạt động',
                ERROR_CODES.SHIPPER_STORE_INACTIVE
            );
        }

        const isOnline = Boolean(
            profile.isOnline
        );

        const isAvailable = Boolean(
            profile.isAvailable
        );

        const canAcceptDelivery = (
            storeIsActive &&
            isOnline &&
            isAvailable &&
            remainingCapacity > 0
        );

        return {
            profileId: String(profile._id),

            employeeCode: profile.employeeCode,

            storeId: String(profile.storeId),

            storeName: store?.name ?? null,

            storeCode: store?.storeCode ?? null,

            storeIsActive,

            vehicleType: profile.vehicleType,

            licensePlate: profile.licensePlate,

            isOnline,

            isAvailable,

            isDelivering: activeDeliveryCount > 0,

            canAcceptDelivery,

            activeDeliveryIds,

            activeDeliveryCount,

            maxActiveDeliveries,

            remainingCapacity,

            lastActiveAt: profile.lastActiveAt
        };
    }

    async buildAuthenticatedUser(
        user,
        session = null
    ) {

        const result = this.sanitizeUser(user);

        if (user.role === ROLES.SHIPPER) {

            result.shipper =
                await this.getShipperIdentity(
                    user,
                    session
                );
        }

        return result;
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

            clientType: context.clientType,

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

        this.assertClientAccess(
            user,
            context.clientType
        );

        const authenticatedUser =
            await this.buildAuthenticatedUser(
                user,
                session
            );

        const refreshToken =
            generateRefreshToken();

        const tokenDocument = new RefreshToken(

            this.buildSessionData(
                user._id,
                refreshToken,
                context
            )
        );

        const payload = {

            ...buildAccessTokenPayload(
                user,
                tokenDocument._id
            ),

            clientType: context.clientType
        };

        const accessToken =
            await signAccessToken(payload);

        await tokenDocument.save({
            session
        });

        return {

            user: authenticatedUser,

            clientType: context.clientType,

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
        if (
            data.clientType !== undefined &&
            data.clientType !== CLIENT_TYPES.MOBILE
        ) {
            throw new ForbiddenError(
                'Chỉ hỗ trợ đăng ký trên Mobile App',
                ERROR_CODES.CLIENT_ACCESS_DENIED
            );
        }

        context = {
            ...context,
            clientType: CLIENT_TYPES.MOBILE
        };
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

                        authProviders: ['LOCAL'],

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
            !passwordValid ||
            !user.authProviders?.includes('LOCAL')
        ) {

            throw new UnauthorizedError(
                'Email hoặc mật khẩu không chính xác',
                ERROR_CODES.INVALID_CREDENTIALS
            );
        }

        this.assertActiveUser(user);

        this.assertClientAccess(
            user,
            data.clientType
        );

        const sessionContext = {

            ...context,

            clientType: data.clientType
        };

        return mongoose.connection.transaction(

            async session => {

                const updatedUser =
                    await User.findOneAndUpdate(

                        {
                            _id: user._id,

                            role: user.role,

                            authProviders: 'LOCAL',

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

                    sessionContext,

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
        if (
            data.clientType !== undefined &&
            data.clientType !== CLIENT_TYPES.MOBILE
        ) {

            throw new ForbiddenError(
                'Google Login chỉ hỗ trợ Mobile App',
                ERROR_CODES.CLIENT_ACCESS_DENIED
            );
        }

        context = {

            ...context,

            clientType: CLIENT_TYPES.MOBILE
        };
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

        if (
            !Object.values(CLIENT_TYPES)
                .includes(context.clientType)
        ) {

            throw new BadRequestError(
                'Loại ứng dụng không hợp lệ',
                ERROR_CODES.CLIENT_TYPE_INVALID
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

                // Verify session client type

                if (
                    !oldSession.clientType ||
                    oldSession.clientType !==
                    context.clientType
                ) {

                    throw new UnauthorizedError(
                        'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
                        ERROR_CODES.SESSION_CLIENT_MISMATCH
                    );
                }

                const user = await User.findOne({

                    _id: oldSession.userId,

                    deletedAt: null

                })
                    .session(session)
                    .exec();

                this.assertActiveUser(user);

                this.assertClientAccess(
                    user,
                    oldSession.clientType
                );

                const authenticatedUser =
                    await this.buildAuthenticatedUser(
                        user,
                        session
                    );

                const newRefreshToken =
                    generateRefreshToken();

                const update =
                    await RefreshToken.updateOne(

                        {
                            _id: oldSession._id,

                            tokenHash: oldTokenHash,

                            clientType:
                                oldSession.clientType,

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

                const payload = {

                    ...buildAccessTokenPayload(
                        user,
                        oldSession._id
                    ),

                    clientType:
                        oldSession.clientType
                };

                const accessToken =
                    await signAccessToken(payload);

                return {

                    user: authenticatedUser,

                    clientType:
                        oldSession.clientType,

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
        disconnectSession(sessionId);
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
        disconnectUser(userId);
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
        disconnectUser(userId);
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

    async deleteUser(userId, actor) {

        this.assertManager(actor);

        const managerId =
            this.getActorId(actor);

        if (
            String(userId) === managerId
        ) {

            throw new BadRequestError(
                'Không thể xóa tài khoản của chính mình'
            );
        }

        const result =
            await mongoose.connection.transaction(

                async session => {

                    const target =
                        await userRepository.findProfileById(

                            userId,

                            { session }
                        );

                    if (!target) {

                        throw new NotFoundError(
                            'Không tìm thấy tài khoản',
                            ERROR_CODES.USER_NOT_FOUND
                        );
                    }

                    if (target.role === ROLES.MANAGER) {

                        throw new ForbiddenError(
                            'Không thể xóa tài khoản quản lý khác'
                        );
                    }

                    if (target.role === ROLES.SHIPPER) {

                        await this.prepareShipperDeactivation(
                            userId,
                            session
                        );
                    }

                    const user =
                        await userRepository.softDelete(

                            userId,

                            { session }
                        );

                    if (!user) {

                        throw new NotFoundError(
                            'Không tìm thấy tài khoản',
                            ERROR_CODES.USER_NOT_FOUND
                        );
                    }

                    await authRepository.revokeAllUserSessions(

                        userId,

                        { session }
                    );

                    if (target.role === ROLES.SHIPPER) {

                        const audit = new AuditLog({

                            userId: managerId,

                            role: ROLES.MANAGER,

                            action: 'SHIPPER_DELETED',

                            resource: 'User',

                            resourceId: user._id,

                            description:
                                'Vô hiệu hóa tài khoản Shipper'
                        });

                        await audit.save({
                            session
                        });
                    }

                    return {

                        deleted: true,

                        userId: String(userId)
                    };
                }
            );

        try {

            await disconnectUser(userId);

        } catch (error) {

            console.warn(
                '[UserService] Socket disconnect failed:',
                error.message
            );
        }

        return result;
    }

}

module.exports = new AuthService();