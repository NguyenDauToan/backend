'use strict';

const {
    User,
    RefreshToken
} = require('../models');

const {
    ROLES,
    USER_STATUS
} = require('../constants');

const AUTH_FIELDS = [
    '_id',
    'fullName',
    'email',
    'phone',
    'avatar',
    'role',
    'status',
    'authProviders',
    'isEmailVerified',
    'isPhoneVerified',
    'passwordChangedAt',
    'deletedAt',
    '+passwordHash',
    '+googleId'
].join(' ');

class AuthRepository {
    async findUserByEmail(email, options = {}) {
        return User.findOne({
            email: email.trim().toLowerCase()
        })
            .select(AUTH_FIELDS)
            .session(options.session || null)
            .lean()
            .exec();
    }

    async findUserByGoogleId(
        googleId,
        options = {}
    ) {
        return User.findOne({
            googleId
        })
            .select(AUTH_FIELDS)
            .session(options.session || null)
            .lean()
            .exec();
    }

    async findUserById(userId, options = {}) {
        return User.findById(userId)
            .select(AUTH_FIELDS)
            .session(options.session || null)
            .lean()
            .exec();
    }

    async createLocalUser(data, options = {}) {
        const user = new User({
            fullName: data.fullName,

            email: data.email,

            phone: data.phone,

            passwordHash: data.passwordHash,

            authProviders: ['LOCAL'],

            role: ROLES.CUSTOMER,

            status: USER_STATUS.ACTIVE,

            isEmailVerified: false,

            isPhoneVerified: false
        });

        return user.save({
            session: options.session
        });
    }

    async createGoogleUser(data, options = {}) {
        const user = new User({
            fullName: data.fullName,

            email: data.email,

            googleId: data.googleId,

            googleLinkedAt: new Date(),

            authProviders: ['GOOGLE'],

            role: ROLES.CUSTOMER,

            status: USER_STATUS.ACTIVE,

            isEmailVerified: true,

            isPhoneVerified: false
        });

        return user.save({
            session: options.session
        });
    }

    async linkGoogleAccount(
        userId,
        googleProfile,
        expectedPasswordHash,
        options = {}
    ) {
        return User.findOneAndUpdate(
            {
                _id: userId,

                role: ROLES.CUSTOMER,

                status: USER_STATUS.ACTIVE,

                deletedAt: null,

                email: googleProfile.email,

                passwordHash: expectedPasswordHash,

                authProviders: 'LOCAL',

                $or: [
                    {
                        googleId: {
                            $exists: false
                        }
                    },
                    {
                        googleId: null
                    }
                ]
            },
            {
                $set: {
                    googleId: googleProfile.googleId,

                    googleLinkedAt: new Date(),

                    isEmailVerified: true
                },

                $addToSet: {
                    authProviders: 'GOOGLE'
                }
            },
            {
                new: true,

                runValidators: true,

                session: options.session
            }
        )
            .select(AUTH_FIELDS)
            .lean()
            .exec();
    }

    async updatePassword(
        userId,
        oldPasswordHash,
        newPasswordHash,
        options = {}
    ) {
        return User.findOneAndUpdate(
            {
                _id: userId,

                passwordHash: oldPasswordHash,

                authProviders: 'LOCAL',

                status: USER_STATUS.ACTIVE,

                deletedAt: null
            },
            {
                $set: {
                    passwordHash: newPasswordHash,

                    passwordChangedAt: new Date()
                }
            },
            {
                new: true,

                runValidators: true,

                session: options.session
            }
        )
            .select('_id passwordChangedAt')
            .lean()
            .exec();
    }

    async createSession(data, options = {}) {
        const session = new RefreshToken({
            userId: data.userId,

            tokenHash: data.tokenHash,

            deviceId: data.deviceId,

            deviceName: data.deviceName,

            ipAddress: data.ipAddress,

            userAgent: data.userAgent,

            expiresAt: data.expiresAt,

            lastUsedAt: new Date()
        });

        return session.save({
            session: options.session
        });
    }

    async findSessionByTokenHash(
        tokenHash,
        options = {}
    ) {
        return RefreshToken.findOne({
            tokenHash
        })
            .select('+tokenHash')
            .session(options.session || null)
            .lean()
            .exec();
    }

    async findActiveSession(
        sessionId,
        userId,
        options = {}
    ) {
        return RefreshToken.findOne({
            _id: sessionId,

            userId,

            revokedAt: null,

            expiresAt: {
                $gt: new Date()
            }
        })
            .session(options.session || null)
            .lean()
            .exec();
    }

    async rotateRefreshToken(
        sessionId,
        oldTokenHash,
        newTokenHash,
        expiresAt,
        options = {}
    ) {
        return RefreshToken.findOneAndUpdate(
            {
                _id: sessionId,

                tokenHash: oldTokenHash,

                revokedAt: null,

                expiresAt: {
                    $gt: new Date()
                }
            },
            {
                $set: {
                    tokenHash: newTokenHash,

                    expiresAt,

                    lastUsedAt: new Date()
                }
            },
            {
                new: true,

                runValidators: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async revokeSession(
        sessionId,
        userId,
        options = {}
    ) {
        return RefreshToken.updateOne(
            {
                _id: sessionId,

                userId,

                revokedAt: null
            },
            {
                $set: {
                    revokedAt: new Date()
                }
            },
            {
                session: options.session
            }
        ).exec();
    }

    async revokeSessionByTokenHash(
        tokenHash,
        options = {}
    ) {
        return RefreshToken.updateOne(
            {
                tokenHash,

                revokedAt: null
            },
            {
                $set: {
                    revokedAt: new Date()
                }
            },
            {
                session: options.session
            }
        ).exec();
    }

    async revokeAllUserSessions(
        userId,
        options = {}
    ) {
        return RefreshToken.updateMany(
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
                session: options.session
            }
        ).exec();
    }

    async findUserSessions(userId, options = {}) {
        return RefreshToken.find({
            userId,

            revokedAt: null,

            expiresAt: {
                $gt: new Date()
            }
        })
            .select(
                '_id deviceId deviceName ' +
                'lastUsedAt expiresAt createdAt'
            )
            .sort({
                lastUsedAt: -1
            })
            .limit(100)
            .session(options.session || null)
            .lean()
            .exec();
    }
}

module.exports = new AuthRepository();