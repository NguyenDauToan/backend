'use strict';

const mongoose = require('mongoose');

const {
    user: userRepository,
    auth: authRepository
} = require('../repositories');

const {
    User,
    Store,
    ShipperProfile,
    Delivery,
    AuditLog
} = require('../models');

const {
    ROLES,
    USER_STATUS,
    ERROR_CODES,
    SHIPPER_VEHICLE_TYPES,
    SHIPPER_AUDIT_ACTIONS,
    ACTIVE_DELIVERY_STATUSES,
    SHIPPER_POLICY
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ForbiddenError,
    ConflictError
} = require('../errors');

const {
    disconnectUser
} = require('../sockets/emitter');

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
    getActorId(actor) {

        const actorId =
            actor?.id ||
            actor?.userId ||
            actor?._id ||
            actor?.sub;

        if (
            !actorId ||
            !mongoose.isObjectIdOrHexString(actorId)
        ) {

            throw new ForbiddenError(
                'Thông tin tài khoản quản lý không hợp lệ'
            );
        }

        return String(actorId);
    }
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


    async prepareShipperDeactivation(
        userId,
        session
    ) {

        // ==========================================
        // VALIDATE USER ID
        // ==========================================

        if (!mongoose.isObjectIdOrHexString(userId)) {

            throw new BadRequestError(
                'ID Shipper không hợp lệ'
            );
        }

        // ==========================================
        // REQUIRE TRANSACTION
        // ==========================================

        if (
            !session ||
            !session.inTransaction()
        ) {

            throw new Error(
                'An active MongoDB transaction is required'
            );
        }

        // ==========================================
        // FIND SHIPPER PROFILE
        // ==========================================

        const profile = await ShipperProfile
            .findOne({
                userId
            })
            .select(
                '_id userId storeId ' +
                'activeDeliveryIds maxActiveDeliveries ' +
                'isOnline isAvailable'
            )
            .session(session)
            .lean()
            .exec();

        if (!profile) {

            throw new ConflictError(
                'Không tìm thấy hồ sơ Shipper',
                ERROR_CODES.SHIPPER_PROFILE_NOT_FOUND
            );
        }

        // ==========================================
        // VERIFY MULTI-ORDER MIGRATION
        // ==========================================

        if (
            !Array.isArray(profile.activeDeliveryIds)
        ) {

            throw new Error(
                'Shipper profile migration is incomplete'
            );
        }

        // ==========================================
        // CHECK ACTIVE DELIVERIES
        // ==========================================

        const activeDeliveryCount =
            profile.activeDeliveryIds.length;

        if (activeDeliveryCount > 0) {

            throw new ConflictError(
                `Shipper còn ${activeDeliveryCount} đơn hàng chưa xử lý`,
                ERROR_CODES.SHIPPER_HAS_ACTIVE_DELIVERY
            );
        }

        // ==========================================
        // ATOMIC DEACTIVATION
        // ==========================================

        const now = new Date();

        const result =
            await ShipperProfile.updateOne(
                {
                    _id: profile._id,

                    userId,

                    activeDeliveryIds: {
                        $size: 0
                    }
                },
                {
                    $set: {

                        isOnline: false,

                        isAvailable: false,

                        lastOfflineAt: now
                    },

                    $inc: {
                        __v: 1
                    }
                },
                {
                    session,

                    runValidators: true
                }
            ).exec();

        if (result.matchedCount !== 1) {

            throw new ConflictError(
                'Trạng thái giao hàng của Shipper đã thay đổi',
                ERROR_CODES.SHIPPER_HAS_ACTIVE_DELIVERY
            );
        }

        // ==========================================
        // VERIFY DELIVERY COLLECTION
        // ==========================================

        const unresolvedDeliveryCount =
            await Delivery.countDocuments({

                shipperId: userId,

                status: {
                    $in: [
                        ...ACTIVE_DELIVERY_STATUSES,
                        'FAILED'
                    ]
                }

            })
                .session(session)
                .exec();

        if (unresolvedDeliveryCount > 0) {

            throw new ConflictError(
                `Shipper còn ${unresolvedDeliveryCount} đơn hàng chưa hoàn tất hoặc chưa trả hàng`,
                ERROR_CODES.SHIPPER_HAS_ACTIVE_DELIVERY
            );
        }

        return true;
    }


    async createShipper(data, actor) {

        this.assertManager(actor);

        const managerId =
            this.getActorId(actor);

        // ==========================================
        // VALIDATE STORE ID
        // ==========================================

        if (
            !mongoose.isObjectIdOrHexString(
                data.storeId
            )
        ) {
            throw new BadRequestError(
                'Chi nhánh không hợp lệ'
            );
        }

        // ==========================================
        // VALIDATE EMPLOYEE CODE
        // ==========================================

        const employeeCode = String(
            data.employeeCode || ''
        )
            .trim()
            .toUpperCase();

        if (
            !/^[A-Z0-9_-]{2,50}$/.test(
                employeeCode
            )
        ) {
            throw new BadRequestError(
                'Mã nhân viên không hợp lệ'
            );
        }

        // ==========================================
        // VALIDATE VEHICLE TYPE
        // ==========================================

        const vehicleType =
            data.vehicleType ||
            SHIPPER_VEHICLE_TYPES.MOTORBIKE;

        if (
            !Object.values(SHIPPER_VEHICLE_TYPES)
                .includes(vehicleType)
        ) {
            throw new BadRequestError(
                'Loại phương tiện không hợp lệ'
            );
        }

        // ==========================================
        // VALIDATE MULTI-ORDER CAPACITY
        // ==========================================

        const maxActiveDeliveries =
            data.maxActiveDeliveries ??
            SHIPPER_POLICY.DEFAULT_MAX_ACTIVE_DELIVERIES;

        if (
            !Number.isSafeInteger(
                maxActiveDeliveries
            ) ||

            maxActiveDeliveries <
            SHIPPER_POLICY.MIN_ACTIVE_DELIVERIES ||

            maxActiveDeliveries >
            SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES
        ) {
            throw new BadRequestError(
                `Giới hạn nhận đơn phải là số nguyên từ ${SHIPPER_POLICY.MIN_ACTIVE_DELIVERIES
                } đến ${SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES
                }`
            );
        }

        // ==========================================
        // VALIDATE PASSWORD
        // ==========================================

        const validation =
            validatePassword(data.password);

        if (!validation.valid) {
            throw new BadRequestError(
                validation.message,
                ERROR_CODES.INVALID_PASSWORD
            );
        }

        // ==========================================
        // NORMALIZE USER DATA
        // ==========================================

        const email =
            normalizeEmail(data.email);

        const phone = data.phone
            ? normalizePhone(data.phone)
            : undefined;

        const passwordHash =
            await hashPassword(data.password);

        // ==========================================
        // MONGODB TRANSACTION
        // ==========================================

        try {

            return await mongoose.connection.transaction(

                async session => {

                    // ==================================
                    // VERIFY MANAGER
                    // ==================================

                    const manager = await User.findOne({

                        _id: managerId,

                        role: ROLES.MANAGER,

                        status: USER_STATUS.ACTIVE,

                        deletedAt: null

                    })
                        .select('_id')
                        .session(session)
                        .lean()
                        .exec();

                    if (!manager) {
                        throw new ForbiddenError(
                            'Tài khoản quản lý không hợp lệ'
                        );
                    }

                    // ==================================
                    // VERIFY STORE
                    // ==================================

                    const store = await Store.findOne({

                        _id: data.storeId,

                        isActive: true

                    })
                        .select(
                            '_id name storeCode isActive'
                        )
                        .session(session)
                        .lean()
                        .exec();

                    if (!store) {
                        throw new NotFoundError(
                            'Chi nhánh không tồn tại hoặc đã ngừng hoạt động'
                        );
                    }

                    // ==================================
                    // CHECK EMPLOYEE CODE
                    // ==================================

                    const existingEmployee =
                        await ShipperProfile.exists({

                            employeeCode

                        })
                            .session(session)
                            .exec();

                    if (existingEmployee) {
                        throw new ConflictError(
                            'Mã nhân viên đã được sử dụng',
                            ERROR_CODES.SHIPPER_EMPLOYEE_CODE_EXISTS
                        );
                    }

                    // ==================================
                    // CREATE USER
                    // ==================================

                    const user = new User({

                        fullName: data.fullName,

                        email,

                        phone,

                        passwordHash,

                        role: ROLES.SHIPPER,

                        status: USER_STATUS.ACTIVE,

                        authProviders: ['LOCAL'],

                        isEmailVerified: false,

                        isPhoneVerified: false
                    });

                    await user.save({
                        session
                    });

                    // ==================================
                    // CREATE SHIPPER PROFILE
                    // ==================================

                    const profile =
                        new ShipperProfile({

                            userId: user._id,

                            employeeCode,

                            storeId: store._id,

                            vehicleType,

                            licensePlate:
                                data.licensePlate || null,

                            note:
                                data.note || null,

                            isOnline: false,

                            isAvailable: false,

                            // Multi-order delivery

                            activeDeliveryIds: [],

                            maxActiveDeliveries,

                            createdBy: managerId
                        });

                    await profile.save({
                        session
                    });

                    // ==================================
                    // CALCULATE DELIVERY CAPACITY
                    // ==================================

                    const activeDeliveryIds =
                        profile.activeDeliveryIds.map(
                            id => String(id)
                        );

                    const activeDeliveryCount =
                        activeDeliveryIds.length;

                    const remainingCapacity =
                        Math.max(
                            0,

                            profile.maxActiveDeliveries -
                            activeDeliveryCount
                        );

                    // ==================================
                    // AUDIT LOG
                    // ==================================

                    const audit = new AuditLog({

                        userId: managerId,

                        role: ROLES.MANAGER,

                        action:
                            SHIPPER_AUDIT_ACTIONS.CREATED,

                        resource: 'ShipperProfile',

                        resourceId: profile._id,

                        newData: {

                            userId: user._id,

                            employeeCode,

                            storeId: store._id,

                            vehicleType,

                            licensePlate:
                                profile.licensePlate,

                            maxActiveDeliveries:
                                profile.maxActiveDeliveries,

                            activeDeliveryCount,

                            isOnline: false,

                            isAvailable: false
                        },

                        description:
                            `Tạo tài khoản Shipper ${employeeCode
                            }, giới hạn ${profile.maxActiveDeliveries
                            } đơn hàng`,

                        status: 'SUCCESS'
                    });

                    await audit.save({
                        session
                    });

                    // ==================================
                    // RETURN RESPONSE
                    // ==================================

                    return {

                        ...this.sanitizeUser(user),

                        shipper: {

                            profileId:
                                String(profile._id),

                            employeeCode,

                            storeId:
                                String(store._id),

                            storeName:
                                store.name,

                            storeCode:
                                store.storeCode,

                            storeIsActive:
                                Boolean(store.isActive),

                            vehicleType,

                            licensePlate:
                                profile.licensePlate,

                            // Availability

                            isOnline:
                                profile.isOnline,

                            isAvailable:
                                profile.isAvailable,

                            isDelivering:
                                activeDeliveryCount > 0,

                            canAcceptDelivery: false,

                            // Multi-order delivery

                            activeDeliveryIds,

                            activeDeliveryCount,

                            maxActiveDeliveries:
                                profile.maxActiveDeliveries,

                            remainingCapacity,

                            // Activity

                            lastActiveAt:
                                profile.lastActiveAt,

                            lastOnlineAt:
                                profile.lastOnlineAt,

                            lastOfflineAt:
                                profile.lastOfflineAt,

                            hiredAt:
                                profile.hiredAt
                        }
                    };
                }
            );

        } catch (error) {

            // ==========================================
            // DUPLICATE KEY ERROR
            // ==========================================

            if (error.code === 11000) {

                if (error.keyPattern?.employeeCode) {

                    throw new ConflictError(
                        'Mã nhân viên đã được sử dụng',
                        ERROR_CODES.SHIPPER_EMPLOYEE_CODE_EXISTS
                    );
                }

                if (error.keyPattern?.phone) {

                    throw new ConflictError(
                        'Số điện thoại đã được sử dụng',
                        ERROR_CODES.PHONE_ALREADY_EXISTS
                    );
                }

                if (error.keyPattern?.email) {

                    throw new ConflictError(
                        'Email đã được sử dụng',
                        ERROR_CODES.EMAIL_ALREADY_EXISTS
                    );
                }

                throw new ConflictError(
                    'Thông tin nhân viên đã tồn tại'
                );
            }

            throw error;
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
        if (data.role === ROLES.SHIPPER) {

            return this.createShipper(
                data,
                actor
            );
        }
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

        const managerId =
            this.getActorId(actor);

        if (
            !Object.values(USER_STATUS)
                .includes(status)
        ) {

            throw new BadRequestError(
                'Trạng thái tài khoản không hợp lệ'
            );
        }

        if (
            String(userId) === managerId
        ) {

            throw new BadRequestError(
                'Không thể thay đổi trạng thái của chính mình'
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
                            'Không thể khóa hoặc vô hiệu hóa quản lý khác'
                        );
                    }

                    if (
                        target.role === ROLES.SHIPPER &&
                        status !== USER_STATUS.ACTIVE
                    ) {

                        await this.prepareShipperDeactivation(
                            userId,
                            session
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

                    if (
                        target.role === ROLES.SHIPPER &&
                        target.status !== status
                    ) {

                        const audit = new AuditLog({

                            userId: managerId,

                            role: ROLES.MANAGER,

                            action:
                                status === USER_STATUS.BLOCKED
                                    ? SHIPPER_AUDIT_ACTIONS.BLOCKED
                                    : SHIPPER_AUDIT_ACTIONS.UPDATED,

                            resource: 'User',

                            resourceId: user._id,

                            oldData: {
                                status: target.status
                            },

                            newData: {
                                status
                            },

                            description:
                                'Cập nhật trạng thái tài khoản Shipper'
                        });

                        await audit.save({
                            session
                        });
                    }

                    return this.sanitizeUser(user);
                }
            );

        // Execute only after successful commit.

        if (status !== USER_STATUS.ACTIVE) {

            try {

                await disconnectUser(userId);

            } catch (error) {

                console.warn(
                    '[UserService] Socket disconnect failed:',
                    error.message
                );
            }
        }

        return result;
    }


    // ==========================
    // SOFT DELETE USER
    // ==========================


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