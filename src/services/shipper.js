
'use strict';

const mongoose = require('mongoose');

const {
    User,
    Store,
    AuditLog
} = require('../models');

const {
    shipper: shipperRepository,
    delivery: deliveryRepository
} = require('../repositories');

const {
    ROLES,
    USER_STATUS,
    ERROR_CODES,
    SHIPPER_POLICY
} = require('../constants');

const {
    UnauthorizedError,
    ForbiddenError,
    NotFoundError,
    ConflictError,
    BadRequestError
} = require('../errors');

class ShipperService {

    // ==========================================
    // HELPERS
    // ==========================================

    assertId(id, name = 'ID') {

        if (!mongoose.isObjectIdOrHexString(id)) {

            throw new BadRequestError(
                `${name} không hợp lệ`
            );
        }
    }

    getActorId(actor) {

        if (!actor) {

            throw new UnauthorizedError(
                'Yêu cầu đăng nhập'
            );
        }

        const userId =
            actor.id ||
            actor.userId ||
            actor._id ||
            actor.sub;

        if (
            !userId ||
            !mongoose.isObjectIdOrHexString(userId)
        ) {

            throw new UnauthorizedError(
                'Tài khoản không hợp lệ'
            );
        }

        return String(userId);
    }

    assertShipper(actor) {

        const userId =
            this.getActorId(actor);

        if (actor.role !== ROLES.SHIPPER) {

            throw new ForbiddenError(
                'Yêu cầu quyền Shipper'
            );
        }

        return userId;
    }

    assertManager(actor) {

        const userId =
            this.getActorId(actor);

        if (actor.role !== ROLES.MANAGER) {

            throw new ForbiddenError(
                'Yêu cầu quyền quản lý'
            );
        }

        return userId;
    }

    async requireActiveUser(
        userId,
        role,
        session = null
    ) {

        const query = User.findOne({

            _id: userId,

            role,

            status: USER_STATUS.ACTIVE,

            deletedAt: null

        })
            .select(
                '_id fullName email phone avatar role status'
            )
            .lean();

        if (session) {
            query.session(session);
        }

        const user = await query.exec();

        if (!user) {

            throw new ForbiddenError(
                'Tài khoản không hoạt động'
            );
        }

        return user;
    }

    async requireProfile(
        userId,
        options = {}
    ) {

        this.assertId(userId, 'Shipper ID');

        const profile =
            await shipperRepository.findByUserId(
                userId,
                options
            );

        if (!profile) {

            throw new NotFoundError(
                'Không tìm thấy hồ sơ Shipper',
                ERROR_CODES.SHIPPER_PROFILE_NOT_FOUND
            );
        }

        return profile;
    }

    async requireStore(
        storeId,
        session = null,
        activeOnly = true
    ) {

        this.assertId(storeId, 'Store ID');

        const filter = {
            _id: storeId
        };

        if (activeOnly) {
            filter.isActive = true;
        }

        const query = Store.findOne(filter)
            .select(
                '_id name storeCode address isActive'
            )
            .lean();

        if (session) {
            query.session(session);
        }

        const store = await query.exec();

        if (!store) {

            throw new ForbiddenError(
                'Chi nhánh không tồn tại hoặc đã ngừng hoạt động',
                ERROR_CODES.SHIPPER_STORE_INACTIVE
            );
        }

        return store;
    }

    // ==========================================
    // SERIALIZE SHIPPER PROFILE
    // ==========================================

    serializeProfile(profile, store = null) {

        if (
            !Array.isArray(profile.activeDeliveryIds) ||

            !Number.isSafeInteger(
                profile.maxActiveDeliveries
            ) ||

            profile.maxActiveDeliveries <
                SHIPPER_POLICY.MIN_ACTIVE_DELIVERIES ||

            profile.maxActiveDeliveries >
                SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES
        ) {

            throw new Error(
                'Invalid shipper delivery capacity'
            );
        }

        const activeDeliveryIds =
            profile.activeDeliveryIds.map(id => {

                if (
                    !mongoose.isObjectIdOrHexString(id)
                ) {

                    throw new Error(
                        'Invalid active delivery ID'
                    );
                }

                return String(id);
            });

        const activeDeliveryCount =
            activeDeliveryIds.length;

        const maxActiveDeliveries =
            profile.maxActiveDeliveries;

        if (
            new Set(activeDeliveryIds).size !==
                activeDeliveryCount ||

            activeDeliveryCount >
                maxActiveDeliveries
        ) {

            throw new Error(
                'Invalid active delivery list'
            );
        }

        const remainingCapacity =
            maxActiveDeliveries -
            activeDeliveryCount;

        const storeIsActive =
            Boolean(store?.isActive);

        return {

            profileId:
                String(profile._id),

            userId:
                String(profile.userId),

            employeeCode:
                profile.employeeCode,

            storeId:
                String(profile.storeId),

            storeName:
                store?.name ?? null,

            storeCode:
                store?.storeCode ?? null,

            storeIsActive,

            vehicleType:
                profile.vehicleType,

            licensePlate:
                profile.licensePlate,

            note:
                profile.note,

            isOnline:
                Boolean(profile.isOnline),

            isAvailable:
                Boolean(profile.isAvailable),

            isDelivering:
                activeDeliveryCount > 0,

            isFullCapacity:
                remainingCapacity === 0,

            canAcceptDelivery: Boolean(

                storeIsActive &&

                profile.isOnline &&

                profile.isAvailable &&

                remainingCapacity > 0
            ),

            activeDeliveryIds,

            activeDeliveryCount,

            maxActiveDeliveries,

            remainingCapacity,

            lastActiveAt:
                profile.lastActiveAt,

            lastOnlineAt:
                profile.lastOnlineAt,

            lastOfflineAt:
                profile.lastOfflineAt,

            hiredAt:
                profile.hiredAt,

            createdAt:
                profile.createdAt,

            updatedAt:
                profile.updatedAt
        };
    }

    // ==========================================
    // PAGINATION
    // ==========================================

    getPagination(
        query = {},
        maxLimit = 100
    ) {

        const page = Number(
            query.page ?? 1
        );

        const limit = Number(
            query.limit ?? 20
        );

        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||

            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > maxLimit ||

            (page - 1) * limit > 10000
        ) {

            throw new BadRequestError(
                'Thông tin phân trang không hợp lệ'
            );
        }

        return {
            page,
            limit
        };
    }

    // ==========================================
    // DATE FILTERS
    // ==========================================

    getDateFilters(query = {}) {

        const filters = {};

        for (const field of ['from', 'to']) {

            if (query[field] != null) {

                const date =
                    new Date(query[field]);

                if (
                    !Number.isFinite(date.getTime())
                ) {

                    throw new BadRequestError(
                        `Ngày ${field} không hợp lệ`
                    );
                }

                filters[field] = date;
            }
        }

        if (
            filters.from &&
            filters.to &&
            filters.from >= filters.to
        ) {

            throw new BadRequestError(
                'Khoảng thời gian không hợp lệ'
            );
        }

        return filters;
    }

    // ==========================================
    // AUDIT LOG
    // ==========================================

    async createAuditLog(
        managerId,
        action,
        profileId,
        oldData,
        newData,
        description,
        session
    ) {

        const audit = new AuditLog({

            userId: managerId,

            role: ROLES.MANAGER,

            action,

            resource: 'ShipperProfile',

            resourceId: profileId,

            oldData,

            newData,

            description,

            status: 'SUCCESS'
        });

        await audit.save({
            session
        });
    }

    // ==========================================
    // GET MY PROFILE
    // ==========================================

    async getProfile(actor) {

        const userId =
            this.assertShipper(actor);

        const [user, profile] =
            await Promise.all([

                this.requireActiveUser(
                    userId,
                    ROLES.SHIPPER
                ),

                this.requireProfile(userId)
            ]);

        const store = await Store
            .findById(profile.storeId)
            .select(
                '_id name storeCode address isActive'
            )
            .lean()
            .exec();

        return {

            user: {

                id: String(user._id),

                fullName: user.fullName,

                email: user.email,

                phone: user.phone,

                avatar: user.avatar,

                role: user.role,

                status: user.status
            },

            shipper:
                this.serializeProfile(
                    profile,
                    store
                )
        };
    }

    // ==========================================
    // GET CAPACITY
    // ==========================================

    async getCapacity(actor) {

        const userId =
            this.assertShipper(actor);

        await this.requireActiveUser(
            userId,
            ROLES.SHIPPER
        );

        const profile =
            await this.requireProfile(userId);

        const store = await Store
            .findById(profile.storeId)
            .select('_id isActive')
            .lean()
            .exec();

        const data =
            this.serializeProfile(
                profile,
                store
            );

        return {

            isOnline:
                data.isOnline,

            isAvailable:
                data.isAvailable,

            isDelivering:
                data.isDelivering,

            isFullCapacity:
                data.isFullCapacity,

            canAcceptDelivery:
                data.canAcceptDelivery,

            activeDeliveryIds:
                data.activeDeliveryIds,

            activeDeliveryCount:
                data.activeDeliveryCount,

            maxActiveDeliveries:
                data.maxActiveDeliveries,

            remainingCapacity:
                data.remainingCapacity
        };
    }

    // ==========================================
    // SET ONLINE
    // ==========================================

    async setOnline(actor) {

        const userId =
            this.assertShipper(actor);

        return mongoose.connection.transaction(

            async session => {

                await this.requireActiveUser(
                    userId,
                    ROLES.SHIPPER,
                    session
                );

                const profile =
                    await this.requireProfile(
                        userId,
                        { session }
                    );

                const store =
                    await this.requireStore(
                        profile.storeId,
                        session
                    );

                if (profile.isOnline) {

                    return this.serializeProfile(
                        profile,
                        store
                    );
                }

                const updated =
                    await shipperRepository.setOnline(
                        userId,
                        { session }
                    );

                if (!updated) {

                    throw new ConflictError(
                        'Trạng thái Shipper đã thay đổi'
                    );
                }

                return this.serializeProfile(
                    updated,
                    store
                );
            }
        );
    }

    // ==========================================
    // SET OFFLINE
    // ==========================================

    async setOffline(actor) {

        const userId =
            this.assertShipper(actor);

        return mongoose.connection.transaction(

            async session => {

                await this.requireActiveUser(
                    userId,
                    ROLES.SHIPPER,
                    session
                );

                const profile =
                    await this.requireProfile(
                        userId,
                        { session }
                    );

                const store = await Store
                    .findById(profile.storeId)
                    .select('_id name storeCode isActive')
                    .session(session)
                    .lean()
                    .exec();

                if (!profile.isOnline) {

                    return this.serializeProfile(
                        profile,
                        store
                    );
                }

                const updated =
                    await shipperRepository.setOffline(
                        userId,
                        { session }
                    );

                if (!updated) {

                    throw new ConflictError(
                        'Trạng thái Shipper đã thay đổi'
                    );
                }

                // Preserve all active deliveries.

                return this.serializeProfile(
                    updated,
                    store
                );
            }
        );
    }

    // ==========================================
    // UPDATE AVAILABILITY
    // ==========================================

    async updateAvailability(
        isAvailable,
        actor
    ) {

        const userId =
            this.assertShipper(actor);

        if (typeof isAvailable !== 'boolean') {

            throw new BadRequestError(
                'Trạng thái nhận đơn không hợp lệ'
            );
        }

        return mongoose.connection.transaction(

            async session => {

                await this.requireActiveUser(
                    userId,
                    ROLES.SHIPPER,
                    session
                );

                const profile =
                    await this.requireProfile(
                        userId,
                        { session }
                    );

                let store;

                if (isAvailable) {

                    if (!profile.isOnline) {

                        throw new ForbiddenError(
                            'Shipper chưa online',
                            ERROR_CODES.SHIPPER_OFFLINE
                        );
                    }

                    store =
                        await this.requireStore(
                            profile.storeId,
                            session
                        );

                } else {

                    store = await Store
                        .findById(profile.storeId)
                        .select(
                            '_id name storeCode isActive'
                        )
                        .session(session)
                        .lean()
                        .exec();
                }

                if (
                    profile.isAvailable === isAvailable
                ) {

                    return this.serializeProfile(
                        profile,
                        store
                    );
                }

                const updated =
                    await shipperRepository
                        .updateAvailability(
                            userId,
                            isAvailable,
                            { session }
                        );

                if (!updated) {

                    throw new ConflictError(
                        'Không thể thay đổi trạng thái nhận đơn'
                    );
                }

                return this.serializeProfile(
                    updated,
                    store
                );
            }
        );
    }

    // ==========================================
    // HEARTBEAT
    // ==========================================

    async heartbeat(actor) {

        const userId =
            this.assertShipper(actor);

        await this.requireActiveUser(
            userId,
            ROLES.SHIPPER
        );

        const profile =
            await shipperRepository.updateHeartbeat(
                userId
            );

        if (!profile) {

            throw new ForbiddenError(
                'Shipper chưa online',
                ERROR_CODES.SHIPPER_OFFLINE
            );
        }

        return {

            isOnline: profile.isOnline,

            isAvailable: profile.isAvailable,

            lastActiveAt: profile.lastActiveAt,

            serverTime: new Date(),

            heartbeatIntervalMs:
                SHIPPER_POLICY.HEARTBEAT_INTERVAL_MS
        };
    }

    // ==========================================
    // AVAILABLE DELIVERIES
    // ==========================================

    async getAvailableDeliveries(
        query = {},
        actor
    ) {

        const userId =
            this.assertShipper(actor);

        await this.requireActiveUser(
            userId,
            ROLES.SHIPPER
        );

        const profile =
            await this.requireProfile(userId);

        const store =
            await this.requireStore(
                profile.storeId
            );

        const pagination =
            this.getPagination(
                query,
                SHIPPER_POLICY.AVAILABLE_ORDERS_MAX_LIMIT
                    ?? 50
            );

        const capacity =
            this.serializeProfile(
                profile,
                store
            );

        // Only expose limited information
        // before a delivery is accepted.

        const result =
            await deliveryRepository
                .findAvailableByStore(
                    profile.storeId,
                    {
                        ...pagination,

                        select: [
                            '_id',
                            'storeId',
                            'trackingCode',
                            'distanceMeters',
                            'estimatedDurationSeconds',
                            'shippingFee',
                            'status',
                            'availableAt',
                            'estimatedDeliveryAt'
                        ].join(' ')
                    }
                );

        return {

            ...result,

            capacity: {

                activeDeliveryCount:
                    capacity.activeDeliveryCount,

                maxActiveDeliveries:
                    capacity.maxActiveDeliveries,

                remainingCapacity:
                    capacity.remainingCapacity,

                canAcceptDelivery:
                    capacity.canAcceptDelivery
            }
        };
    }

    // ==========================================
    // ACTIVE AND UNRESOLVED DELIVERIES
    // ==========================================

    async getActiveDeliveries(actor) {

        const userId =
            this.assertShipper(actor);

        await this.requireActiveUser(
            userId,
            ROLES.SHIPPER
        );

        return mongoose.connection.transaction(

            async session => {

                const profile =
                    await this.requireProfile(
                        userId,
                        { session }
                    );

                const store = await Store
                    .findById(profile.storeId)
                    .select('_id name storeCode isActive')
                    .session(session)
                    .lean()
                    .exec();

                const capacity =
                    this.serializeProfile(
                        profile,
                        store
                    );

                const deliveries =
                    await deliveryRepository
                        .findUnresolvedByShipperId(
                            userId,
                            { session }
                        );

                const expectedIds =
                    new Set(
                        capacity.activeDeliveryIds
                    );

                const actualIds =
                    new Set(
                        deliveries.map(
                            item => String(item._id)
                        )
                    );

                const unresolvedCount =
                    await deliveryRepository
                        .countUnresolvedByShipperId(
                            userId,
                            { session }
                        );

                if (

                    unresolvedCount !==
                        expectedIds.size ||

                    expectedIds.size !==
                        actualIds.size ||

                    deliveries.some(item =>

                        !expectedIds.has(
                            String(item._id)
                        ) ||

                        String(item.storeId) !==
                            String(profile.storeId)
                    )
                ) {

                    throw new ConflictError(
                        'Dữ liệu giao hàng không đồng nhất'
                    );
                }

                return {

                    items: deliveries,

                    total: deliveries.length,

                    capacity: {

                        activeDeliveryCount:
                            capacity.activeDeliveryCount,

                        maxActiveDeliveries:
                            capacity.maxActiveDeliveries,

                        remainingCapacity:
                            capacity.remainingCapacity,

                        canAcceptDelivery:
                            capacity.canAcceptDelivery
                    }
                };
            }
        );
    }

    // ==========================================
    // DELIVERY HISTORY
    // ==========================================

    async getHistory(
        query = {},
        actor
    ) {

        const userId =
            this.assertShipper(actor);

        await this.requireActiveUser(
            userId,
            ROLES.SHIPPER
        );

        const filters =
            this.getDateFilters(query);

        if (query.status) {

            if (
                ![
                    'DELIVERED',
                    'FAILED',
                    'CANCELLED'
                ].includes(query.status)
            ) {

                throw new BadRequestError(
                    'Trạng thái lịch sử không hợp lệ'
                );
            }

            filters.status =
                query.status;
        }

        return deliveryRepository.getHistory(

            userId,

            filters,

            this.getPagination(
                query,
                100
            )
        );
    }

    // ==========================================
    // MY STATISTICS
    // ==========================================

    async getStatistics(
        query = {},
        actor
    ) {

        const userId =
            this.assertShipper(actor);

        await this.requireActiveUser(
            userId,
            ROLES.SHIPPER
        );

        const filters =
            this.getDateFilters(query);

        const [statistics, capacity] =
            await Promise.all([

                deliveryRepository.getStatistics(
                    userId,
                    filters
                ),

                this.getCapacity(actor)
            ]);

        return {

            statistics,

            capacity,

            period: {

                from:
                    filters.from ?? null,

                to:
                    filters.to ?? null
            }
        };
    }

    // ==========================================
    // MANAGER - LIST SHIPPERS
    // ==========================================

    async getShippers(
        query = {},
        actor
    ) {

        const managerId =
            this.assertManager(actor);

        await this.requireActiveUser(
            managerId,
            ROLES.MANAGER
        );

        const filter = {};

        if (query.storeId) {

            this.assertId(
                query.storeId,
                'Store ID'
            );

            filter.storeId =
                query.storeId;
        }

        for (const field of [
            'isOnline',
            'isAvailable'
        ]) {

            if (query[field] !== undefined) {

                if (
                    typeof query[field] !== 'boolean'
                ) {

                    throw new BadRequestError(
                        `${field} không hợp lệ`
                    );
                }

                filter[field] =
                    query[field];
            }
        }

        const result =
            await shipperRepository.paginate(
                filter,
                {
                    ...this.getPagination(query),

                    sort: {
                        createdAt: -1,
                        _id: -1
                    }
                }
            );

        // Batch queries to avoid N+1 queries.

        const userIds =
            result.items.map(
                item => item.userId
            );

        const storeIds = [

            ...new Set(

                result.items.map(
                    item => String(item.storeId)
                )
            )
        ];

        const [users, stores] =
            await Promise.all([

                User.find({

                    _id: {
                        $in: userIds
                    },

                    role: ROLES.SHIPPER

                })
                    .select(
                        '_id fullName email phone avatar status deletedAt'
                    )
                    .lean()
                    .exec(),

                Store.find({

                    _id: {
                        $in: storeIds
                    }

                })
                    .select(
                        '_id name storeCode isActive'
                    )
                    .lean()
                    .exec()
            ]);

        const userMap = new Map(

            users.map(user => [

                String(user._id),

                user
            ])
        );

        const storeMap = new Map(

            stores.map(store => [

                String(store._id),

                store
            ])
        );

        return {

            ...result,

            items: result.items.map(profile => {

                const user =
                    userMap.get(
                        String(profile.userId)
                    );

                const store =
                    storeMap.get(
                        String(profile.storeId)
                    );

                const data =
                    this.serializeProfile(
                        profile,
                        store
                    );

                return {

                    ...data,

                    canAcceptDelivery: Boolean(

                        data.canAcceptDelivery &&

                        user?.status ===
                            USER_STATUS.ACTIVE &&

                        !user.deletedAt
                    ),

                    user: user ?? null
                };
            })
        };
    }

    // ==========================================
    // MANAGER - SHIPPER DETAILS
    // ==========================================

    async getShipperById(
        userId,
        actor
    ) {

        const managerId =
            this.assertManager(actor);

        this.assertId(
            userId,
            'Shipper ID'
        );

        await this.requireActiveUser(
            managerId,
            ROLES.MANAGER
        );

        const [user, profile] =
            await Promise.all([

                User.findOne({

                    _id: userId,

                    role: ROLES.SHIPPER

                })
                    .select(
                        '_id fullName email phone avatar status deletedAt'
                    )
                    .lean()
                    .exec(),

                this.requireProfile(userId)
            ]);

        if (!user) {

            throw new NotFoundError(
                'Không tìm thấy tài khoản Shipper'
            );
        }

        const store = await Store
            .findById(profile.storeId)
            .select('_id name storeCode isActive')
            .lean()
            .exec();

        const data =
            this.serializeProfile(
                profile,
                store
            );

        return {

            user,

            shipper: {

                ...data,

                canAcceptDelivery: Boolean(

                    data.canAcceptDelivery &&

                    user.status ===
                        USER_STATUS.ACTIVE &&

                    !user.deletedAt
                )
            }
        };
    }

    // ==========================================
    // MANAGER - UPDATE SHIPPER PROFILE
    // ==========================================

    async updateProfile(
        userId,
        data,
        actor
    ) {

        const managerId =
            this.assertManager(actor);

        this.assertId(
            userId,
            'Shipper ID'
        );

        const allowedFields = [
            'vehicleType',
            'licensePlate',
            'note'
        ];

        const update = {};

        for (const field of allowedFields) {

            if (Object.hasOwn(data, field)) {

                update[field] =
                    data[field];
            }
        }

        if (Object.keys(update).length === 0) {

            throw new BadRequestError(
                'Không có thông tin cần cập nhật'
            );
        }

        return mongoose.connection.transaction(

            async session => {

                await this.requireActiveUser(
                    managerId,
                    ROLES.MANAGER,
                    session
                );

                await this.requireActiveUser(
                    userId,
                    ROLES.SHIPPER,
                    session
                );

                const profile =
                    await this.requireProfile(
                        userId,
                        { session }
                    );

                const updated =
                    await shipperRepository.updateProfile(
                        userId,
                        update,
                        { session }
                    );

                if (!updated) {

                    throw new ConflictError(
                        'Không thể cập nhật hồ sơ Shipper'
                    );
                }

                const oldData = {};

                const newData = {};

                for (const field of Object.keys(update)) {

                    oldData[field] =
                        profile[field];

                    newData[field] =
                        updated[field];
                }

                await this.createAuditLog(

                    managerId,

                    'SHIPPER_PROFILE_UPDATED',

                    profile._id,

                    oldData,

                    newData,

                    'Cập nhật hồ sơ Shipper',

                    session
                );

                const store = await Store
                    .findById(updated.storeId)
                    .select(
                        '_id name storeCode isActive'
                    )
                    .session(session)
                    .lean()
                    .exec();

                return this.serializeProfile(
                    updated,
                    store
                );
            }
        );
    }

    // ==========================================
    // MANAGER - UPDATE CAPACITY
    // ==========================================

    async updateCapacity(
        userId,
        maxActiveDeliveries,
        actor
    ) {

        const managerId =
            this.assertManager(actor);

        this.assertId(
            userId,
            'Shipper ID'
        );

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
                'Giới hạn nhận đơn không hợp lệ'
            );
        }

        return mongoose.connection.transaction(

            async session => {

                await this.requireActiveUser(
                    managerId,
                    ROLES.MANAGER,
                    session
                );

                await this.requireActiveUser(
                    userId,
                    ROLES.SHIPPER,
                    session
                );

                const profile =
                    await this.requireProfile(
                        userId,
                        { session }
                    );

                const current =
                    this.serializeProfile(profile);

                if (
                    maxActiveDeliveries <
                    current.activeDeliveryCount
                ) {

                    throw new ConflictError(
                        'Giới hạn mới thấp hơn số đơn đang giữ',
                        ERROR_CODES.SHIPPER_CAPACITY_BELOW_ACTIVE_COUNT
                    );
                }

                const store = await Store
                    .findById(profile.storeId)
                    .select(
                        '_id name storeCode isActive'
                    )
                    .session(session)
                    .lean()
                    .exec();

                if (
                    profile.maxActiveDeliveries ===
                    maxActiveDeliveries
                ) {

                    return this.serializeProfile(
                        profile,
                        store
                    );
                }

                const updated =
                    await shipperRepository.updateCapacity(
                        userId,
                        maxActiveDeliveries,
                        { session }
                    );

                if (!updated) {

                    throw new ConflictError(
                        'Không thể thay đổi giới hạn nhận đơn',
                        ERROR_CODES.SHIPPER_CAPACITY_BELOW_ACTIVE_COUNT
                    );
                }

                await this.createAuditLog(

                    managerId,

                    'SHIPPER_CAPACITY_UPDATED',

                    profile._id,

                    {
                        maxActiveDeliveries:
                            profile.maxActiveDeliveries
                    },

                    {
                        maxActiveDeliveries,

                        activeDeliveryCount:
                            updated.activeDeliveryIds.length
                    },

                    'Thay đổi giới hạn nhận đơn của Shipper',

                    session
                );

                return this.serializeProfile(
                    updated,
                    store
                );
            }
        );
    }

    // ==========================================
    // MANAGER - CHANGE STORE
    // ==========================================

    async changeStore(
        userId,
        storeId,
        actor
    ) {

        const managerId =
            this.assertManager(actor);

        this.assertId(
            userId,
            'Shipper ID'
        );

        this.assertId(
            storeId,
            'Store ID'
        );

        return mongoose.connection.transaction(

            async session => {

                await this.requireActiveUser(
                    managerId,
                    ROLES.MANAGER,
                    session
                );

                await this.requireActiveUser(
                    userId,
                    ROLES.SHIPPER,
                    session
                );

                const profile =
                    await this.requireProfile(
                        userId,
                        { session }
                    );

                const store =
                    await this.requireStore(
                        storeId,
                        session
                    );

                const capacity =
                    this.serializeProfile(profile);

                if (
                    String(profile.storeId) ===
                    String(storeId)
                ) {

                    return this.serializeProfile(
                        profile,
                        store
                    );
                }

                if (
                    capacity.activeDeliveryCount > 0
                ) {

                    throw new ConflictError(
                        'Shipper còn đơn hàng chưa xử lý',
                        ERROR_CODES.SHIPPER_HAS_ACTIVE_DELIVERY
                    );
                }

                const updated =
                    await shipperRepository.changeStore(
                        userId,
                        storeId,
                        { session }
                    );

                if (!updated) {

                    throw new ConflictError(
                        'Không thể chuyển chi nhánh',
                        ERROR_CODES.SHIPPER_HAS_ACTIVE_DELIVERY
                    );
                }

                const unresolved =
                    await deliveryRepository
                        .hasUnresolvedDelivery(
                            userId,
                            { session }
                        );

                if (unresolved) {

                    throw new ConflictError(
                        'Shipper còn đơn hàng chưa hoàn tất',
                        ERROR_CODES.SHIPPER_HAS_ACTIVE_DELIVERY
                    );
                }

                await this.createAuditLog(

                    managerId,

                    'SHIPPER_STORE_CHANGED',

                    profile._id,

                    {
                        storeId: profile.storeId
                    },

                    {
                        storeId: store._id,

                        isOnline: false,

                        isAvailable: false
                    },

                    'Chuyển chi nhánh Shipper',

                    session
                );

                return this.serializeProfile(
                    updated,
                    store
                );
            }
        );
    }

    // ==========================================
    // MANAGER - STORE STATISTICS
    // ==========================================

    async getStoreStatistics(
        storeId,
        actor
    ) {

        const managerId =
            this.assertManager(actor);

        await this.requireActiveUser(
            managerId,
            ROLES.MANAGER
        );

        const store =
            await this.requireStore(
                storeId,
                null,
                false
            );

        const [statistics, availableDeliveries] =
            await Promise.all([

                shipperRepository
                    .getStoreStatistics(
                        storeId
                    ),

                deliveryRepository
                    .countAvailableByStore(
                        storeId
                    )
            ]);

        return {

            store: {

                id: String(store._id),

                name: store.name,

                storeCode: store.storeCode,

                isActive: store.isActive
            },

            ...statistics,

            availableCapacity:
                store.isActive
                    ? statistics.availableCapacity
                    : 0,

            availableDeliveries
        };
    }
}

module.exports = new ShipperService();
