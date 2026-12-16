'use strict';

const mongoose = require('mongoose');

const {
    user: userRepository,
    auth: authRepository
} = require('../repositories');

const {
    User
} = require('../models');

const {
    ROLES,
    USER_STATUS,
    ERROR_CODES
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ForbiddenError,
    ConflictError
} = require('../errors');

const {
    hashPassword,
    validatePassword
} = require('../utils/password');

const {
    normalizeEmail
} = require('../utils/sanitize');

const {
    normalizePhone
} = require('../utils/phone');

class UserService {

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
            gender: user.gender || null,
            dateOfBirth: user.dateOfBirth || null,
            role: user.role,
            status: user.status,

            authProviders:
                user.authProviders || [],

            isEmailVerified:
                user.isEmailVerified === true,

            isPhoneVerified:
                user.isPhoneVerified === true,

            lastLoginAt: user.lastLoginAt,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt
        };
    }

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền thực hiện thao tác này',
                ERROR_CODES.PERMISSION_DENIED
            );
        }
    }

    assertStaff(actor) {
        if (
            !actor ||
            ![
                ROLES.MANAGER,
                ROLES.SUPPORT
            ].includes(actor.role)
        ) {
            throw new ForbiddenError(
                'Bạn không có quyền truy cập',
                ERROR_CODES.PERMISSION_DENIED
            );
        }
    }

    // ==========================
    // GET PROFILE
    // ==========================

    async getProfile(userId) {
        const user =
            await userRepository.findProfileById(
                userId
            );

        if (!user) {
            throw new NotFoundError(
                'Không tìm thấy tài khoản',
                ERROR_CODES.USER_NOT_FOUND
            );
        }

        return this.sanitizeUser(user);
    }

    // ==========================
    // UPDATE PROFILE
    // ==========================

    async updateProfile(userId, data) {
        const allowedFields = [
            'fullName',
            'avatar',
            'gender',
            'dateOfBirth'
        ];

        const update = {};

        for (const field of allowedFields) {
            if (data[field] !== undefined) {
                update[field] = data[field];
            }
        }

        if (!Object.keys(update).length) {
            throw new BadRequestError(
                'Không có thông tin cần cập nhật'
            );
        }

        const user =
            await userRepository.updateProfile(
                userId,
                update
            );

        if (!user) {
            throw new NotFoundError(
                'Không tìm thấy tài khoản',
                ERROR_CODES.USER_NOT_FOUND
            );
        }

        return this.sanitizeUser(user);
    }

    // ==========================
    // GET USER BY ID
    // ==========================

    async getUserById(userId, actor) {
        this.assertStaff(actor);

        const user =
            await userRepository.findProfileById(
                userId
            );

        if (
            !user ||
            (
                actor.role === ROLES.SUPPORT &&
                user.role !== ROLES.CUSTOMER
            )
        ) {
            throw new NotFoundError(
                'Không tìm thấy người dùng',
                ERROR_CODES.USER_NOT_FOUND
            );
        }

        return this.sanitizeUser(user);
    }

    // ==========================
    // LIST USERS
    // ==========================

    async getUsers(query = {}, actor) {
        this.assertStaff(actor);

        const filter = { ...query };

        if (actor.role === ROLES.SUPPORT) {
            filter.role = ROLES.CUSTOMER;
        }

        const result =
            await userRepository.findUsers(filter);

        return {
            items: result.items.map(
                user => this.sanitizeUser(user)
            ),

            pagination: result.pagination
        };
    }

    // ==========================
    // CREATE STAFF
    // ==========================

    async createStaff(data, actor) {
        this.assertManager(actor);

        if (
            ![
                ROLES.SUPPORT,
                ROLES.MANAGER
            ].includes(data.role)
        ) {
            throw new BadRequestError(
                'Vai trò nhân viên không hợp lệ'
            );
        }

        const validation =
            validatePassword(data.password);

        if (!validation.valid) {
            throw new BadRequestError(
                validation.message,
                ERROR_CODES.INVALID_PASSWORD
            );
        }

        const email = normalizeEmail(data.email);

        const phone = data.phone
            ? normalizePhone(data.phone)
            : undefined;

        const passwordHash =
            await hashPassword(data.password);

        try {
            const user = await User.create({
                fullName: data.fullName,
                email,
                phone,
                passwordHash,

                role: data.role,

                status: USER_STATUS.ACTIVE,

                authProviders: ['LOCAL'],

                isEmailVerified: false,

                isPhoneVerified: false
            });

            return this.sanitizeUser(user);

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
    // UPDATE USER STATUS
    // ==========================

    async updateStatus(userId, status, actor) {
        this.assertManager(actor);

        if (
            !Object.values(USER_STATUS).includes(
                status
            )
        ) {
            throw new BadRequestError(
                'Trạng thái tài khoản không hợp lệ'
            );
        }

        if (String(userId) === String(actor.id)) {
            throw new BadRequestError(
                'Không thể thay đổi trạng thái của chính mình'
            );
        }

        return mongoose.connection.transaction(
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
                        'Không thể khóa hoặc vô hiệu hóa quản lý khác'
                    );
                }

                const user =
                    await userRepository.updateStatus(
                        userId,
                        status,
                        { session }
                    );

                if (!user) {
                    throw new NotFoundError(
                        'Không tìm thấy tài khoản',
                        ERROR_CODES.USER_NOT_FOUND
                    );
                }

                if (status !== USER_STATUS.ACTIVE) {
                    await authRepository.revokeAllUserSessions(
                        userId,
                        { session }
                    );
                }

                return this.sanitizeUser(user);
            }
        );
    }

    // ==========================
    // SOFT DELETE USER
    // ==========================

    async deleteUser(userId, actor) {
        this.assertManager(actor);

        if (String(userId) === String(actor.id)) {
            throw new BadRequestError(
                'Không thể xóa tài khoản của chính mình'
            );
        }

        return mongoose.connection.transaction(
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

                return {
                    deleted: true,
                    userId: String(userId)
                };
            }
        );
    }

    // ==========================
    // USER STATISTICS
    // ==========================

    async getStatistics(actor) {
        this.assertManager(actor);

        const [
            totalCustomers,
            activeCustomers
        ] = await Promise.all([
            userRepository.countCustomers(),

            userRepository.countActiveCustomers()
        ]);

        return {
            totalCustomers,
            activeCustomers
        };
    }
}

module.exports = new UserService();