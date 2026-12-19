'use strict';

const mongoose = require('mongoose');

const {
    Store
} = require('../models');

const {
    DELIVERY_STATUS
} = require('../constants');

const {
    BadRequestError,
    ForbiddenError,
    ConflictError
} = require('../errors');

const deliveryService = require('./delivery');

const shipperRepository = require(
    '../repositories/shipper'
);

const deliveryRepository = require(
    '../repositories/delivery'
);

class ShipperAppService {

    // ==========================================
    // GET STORE
    // ==========================================

    async getStore(storeId, session = null) {

        const query = Store.findById(storeId)
            .select('_id name isActive')
            .lean();

        if (session) {
            query.session(session);
        }

        return query.exec();
    }

    // ==========================================
    // SERIALIZE PROFILE
    // ==========================================

    serializeProfile(user, profile, store) {

        const activeDeliveryCount =
            profile.activeDeliveryIds.length;

        const remainingCapacity =
            Math.max(
                0,
                profile.maxActiveDeliveries -
                activeDeliveryCount
            );

        return {

            userId: String(user._id),

            profileId: String(profile._id),

            fullName: user.fullName,

            phone: user.phone ?? null,

            employeeCode: profile.employeeCode,

            storeId: String(profile.storeId),

            storeName: store?.name ?? null,

            storeActive: store?.isActive === true,

            vehicleType: profile.vehicleType,

            licensePlate: profile.licensePlate,

            isOnline: profile.isOnline,

            isAvailable: profile.isAvailable,

            activeDeliveryIds:
                profile.activeDeliveryIds.map(
                    id => String(id)
                ),

            maxActiveDeliveries:
                profile.maxActiveDeliveries,

            activeDeliveryCount,

            remainingCapacity,

            canAcceptDelivery: Boolean(

                store?.isActive &&

                profile.isOnline &&

                profile.isAvailable &&

                remainingCapacity > 0
            ),

            lastActiveAt: profile.lastActiveAt,

            lastOnlineAt: profile.lastOnlineAt,

            lastOfflineAt: profile.lastOfflineAt
        };
    }

    // ==========================================
    // VERIFY PROFILE UPDATE
    // ==========================================

    requireUpdatedProfile(profile) {

        if (!profile) {

            throw new ConflictError(
                'Trạng thái Shipper đã thay đổi, vui lòng tải lại'
            );
        }

        return profile;
    }

    // ==========================================
    // GET MY PROFILE
    // ==========================================

    async getProfile(actor) {

        const { user, profile } =
            await deliveryService.getShipperContext(
                actor
            );

        const store = await this.getStore(
            profile.storeId
        );

        return this.serializeProfile(
            user,
            profile,
            store
        );
    }

    // ==========================================
    // UPDATE PRESENCE
    // ==========================================

    async updatePresence(data, actor) {

        if (

            typeof data?.isOnline !== 'boolean' ||

            typeof data?.isAvailable !== 'boolean'
        ) {

            throw new BadRequestError(
                'Trạng thái hoạt động không hợp lệ'
            );
        }

        if (
            !data.isOnline &&
            data.isAvailable
        ) {

            throw new BadRequestError(
                'Shipper offline không thể bật nhận đơn'
            );
        }

        return mongoose.connection.transaction(

            async session => {

                const { user, profile } =
                    await deliveryService.getShipperContext(
                        actor,
                        session
                    );

                const store = await this.getStore(
                    profile.storeId,
                    session
                );

                if (
                    data.isOnline &&
                    !store?.isActive
                ) {

                    throw new ForbiddenError(
                        'Chi nhánh đã ngừng hoạt động'
                    );
                }

                let updated = profile;

                // ==========================
                // GO OFFLINE
                // ==========================

                if (!data.isOnline) {

                    if (profile.isOnline) {

                        updated =
                            this.requireUpdatedProfile(

                                await shipperRepository.setOffline(

                                    user._id,

                                    { session }
                                )
                            );

                    } else if (profile.isAvailable) {

                        updated =
                            this.requireUpdatedProfile(

                                await shipperRepository.updateAvailability(

                                    user._id,

                                    false,

                                    { session }
                                )
                            );
                    }

                    // Không xóa activeDeliveryIds.
                    // Shipper vẫn phải xử lý các đơn đã nhận.

                    return this.serializeProfile(
                        user,
                        updated,
                        store
                    );
                }

                // ==========================
                // GO ONLINE
                // ==========================

                if (!profile.isOnline) {

                    updated =
                        this.requireUpdatedProfile(

                            await shipperRepository.setOnline(

                                user._id,

                                { session }
                            )
                        );
                }

                // ==========================
                // UPDATE AVAILABILITY
                // ==========================

                if (
                    updated.isAvailable !==
                    data.isAvailable
                ) {

                    updated =
                        this.requireUpdatedProfile(

                            await shipperRepository.updateAvailability(

                                user._id,

                                data.isAvailable,

                                { session }
                            )
                        );
                }

                // ==========================
                // UPDATE LAST ACTIVE TIME
                // ==========================

                updated =
                    this.requireUpdatedProfile(

                        await shipperRepository.updateHeartbeat(

                            user._id,

                            { session }
                        )
                    );

                return this.serializeProfile(
                    user,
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

        return mongoose.connection.transaction(

            async session => {

                const { user, profile } =
                    await deliveryService.getShipperContext(
                        actor,
                        session
                    );

                if (!profile.isOnline) {

                    throw new ConflictError(
                        'Shipper chưa online'
                    );
                }

                const updated =
                    this.requireUpdatedProfile(

                        await shipperRepository.updateHeartbeat(

                            user._id,

                            { session }
                        )
                    );

                return {

                    isOnline: updated.isOnline,

                    isAvailable: updated.isAvailable,

                    lastActiveAt: updated.lastActiveAt
                };
            }
        );
    }

    // ==========================================
    // DELIVERY HISTORY
    // ==========================================

    async getHistory(query, actor) {

        const { user } =
            await deliveryService.getShipperContext(
                actor
            );

        return deliveryRepository.getHistory(

            user._id,

            {
                status: query.status,

                from: query.from,

                to: query.to
            },

            {
                page: query.page ?? 1,

                limit: query.limit ?? 20,

                select:
                    '_id orderId storeId trackingCode status ' +
                    'acceptedAt pickedUpAt startedAt deliveredAt ' +
                    'failedAt cancelledAt failureReason ' +
                    'codCollectedAmount codReportedAt ' +
                    'codReconciledAt createdAt updatedAt'
            }
        );
    }

    // ==========================================
    // SHIPPER STATISTICS
    // ==========================================

    async getStatistics(query, actor) {

        const { user, profile } =
            await deliveryService.getShipperContext(
                actor
            );

        const statistics =
            await deliveryRepository.getStatistics(

                user._id,

                {
                    from: query.from,

                    to: query.to
                }
            );

        const activeDeliveryCount =
            profile.activeDeliveryIds.length;

        return {

            ...statistics,

            activeDeliveryCount,

            maxActiveDeliveries:
                profile.maxActiveDeliveries,
                
            unresolved: statistics.total === 0
                ? 0
                : statistics.unresolved,
            remainingCapacity: Math.max(

                0,

                profile.maxActiveDeliveries -
                activeDeliveryCount
            )
        };
    }

    // ==========================================
    // GET PENDING COD
    // ==========================================

    async getPendingCod(query, actor) {

        const { user } =
            await deliveryService.getShipperContext(
                actor
            );

        return deliveryRepository.paginate(

            {
                shipperId: user._id,

                status: DELIVERY_STATUS.DELIVERED,

                codCollectedAmount: {
                    $gt: 0
                },

                codReportedAt: {
                    $type: 'date'
                },

                codReconciledAt: null
            },

            {
                page: query.page ?? 1,

                limit: query.limit ?? 20,

                sort: {

                    codReportedAt: -1,

                    _id: -1
                },

                select:
                    '_id orderId storeId trackingCode status ' +
                    'codCollectedAmount codReportedAt ' +
                    'codReconciledAt deliveredAt'
            }
        );
    }
}

module.exports = new ShipperAppService();