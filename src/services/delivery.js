
'use strict';

const mongoose = require('mongoose');

const {
    Delivery,
    Order,
    Setting
} = require('../models');

const {
    ROLES,
    ERROR_CODES,
    ORDER_STATUS,
    DELIVERY_STATUS
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ForbiddenError,
    ConflictError,
    ServiceUnavailableError
} = require('../errors');

const {
    generateTrackingCode
} = require('../utils/orderCode');

const {
    haversineDistance,
    isValidCoordinates,
    toGeoJSONPoint
} = require('../utils/geo');

const googleMaps = require(
    '../integrations/google-maps'
);

const storeService = require('./store');

const addressService = require('./address');

const settingService = require('./setting');

const DEFAULT_POLICY = Object.freeze({
    baseFee: 15000,

    includedKm: 2,

    pricePerKm: 5000,

    maxDistanceKm: 30,

    estimatedSpeedKmh: 25,

    preparationMinutes: 15
});

const DELIVERY_TRANSITIONS = Object.freeze({
    PENDING: [
        'ASSIGNED',
        'CANCELLED'
    ],

    ASSIGNED: [
        'PICKED_UP',
        'CANCELLED'
    ],

    PICKED_UP: [
        'IN_TRANSIT',
        'FAILED'
    ],

    IN_TRANSIT: [
        'DELIVERED',
        'FAILED'
    ],

    FAILED: [
        'ASSIGNED',
        'CANCELLED'
    ],

    DELIVERED: [],

    CANCELLED: []
});

class DeliveryService {

    // ==========================
    // HELPERS
    // ==========================

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền quản lý giao hàng'
            );
        }
    }

    assertOrderAccess(order, actor) {
        if (!actor) {
            throw new ForbiddenError(
                'Bạn không có quyền truy cập đơn hàng'
            );
        }

        if (
            actor.role === ROLES.MANAGER ||
            actor.role === ROLES.SUPPORT
        ) {
            return;
        }

        if (
            actor.role !== ROLES.CUSTOMER ||
            String(order.userId) !== String(actor.id)
        ) {
            throw new ForbiddenError(
                'Bạn không có quyền truy cập đơn hàng'
            );
        }
    }

    // ==========================
    // GET SHIPPING POLICY
    // ==========================

    async getShippingPolicy(options = {}) {
        return settingService.getValue(
            'delivery.policy',
            options
        );
    }

    // ==========================
    // CALCULATE SHIPPING FEE
    // ==========================

    calculateShippingFee(
        distanceMeters,
        policy = DEFAULT_POLICY
    ) {
        if (
            !Number.isSafeInteger(distanceMeters) ||
            distanceMeters < 0
        ) {
            throw new BadRequestError(
                'Khoảng cách giao hàng không hợp lệ'
            );
        }

        const distanceKm =
            distanceMeters / 1000;

        if (distanceKm > policy.maxDistanceKm) {
            throw new BadRequestError(
                'Địa chỉ vượt quá phạm vi giao hàng',
                ERROR_CODES.DELIVERY_OUT_OF_RANGE
            );
        }

        const extraKm = Math.max(
            0,

            Math.ceil(
                distanceKm - policy.includedKm
            )
        );

        const shippingFee =
            policy.baseFee +
            extraKm * policy.pricePerKm;

        if (!Number.isSafeInteger(shippingFee)) {
            throw new BadRequestError(
                'Phí giao hàng không hợp lệ'
            );
        }

        return shippingFee;
    }

    // ==========================
    // ESTIMATE ROUTE
    // ==========================

    async estimateRoute(
        origin,
        destination,
        policy
    ) {
        if (googleMaps.enabled) {
            return googleMaps.computeRoute(
                origin,
                destination
            );
        }

        // Development estimate only.
        if (process.env.NODE_ENV === 'production') {
            throw new ServiceUnavailableError(
                'Dịch vụ tính tuyến đường chưa được cấu hình',
                ERROR_CODES.GOOGLE_MAPS_ERROR
            );
        }

        const directDistance = haversineDistance(
            origin.latitude,

            origin.longitude,

            destination.latitude,

            destination.longitude
        );

        const estimatedDistance =
            directDistance * 1.3;

        const distanceMeters = Math.ceil(
            estimatedDistance * 1000
        );

        const durationSeconds = Math.ceil(
            estimatedDistance /
            policy.estimatedSpeedKmh *
            3600
        );

        return {
            distanceMeters,

            distanceKm: Number(
                estimatedDistance.toFixed(2)
            ),

            durationSeconds,

            durationMinutes: Math.ceil(
                durationSeconds / 60
            ),

            source: 'ESTIMATED'
        };
    }

    // ==========================
    // ESTIMATE SHIPPING
    // ==========================

    async estimateShipping(
        userId,
        data,
        items
    ) {
        const address =
            await addressService.getAddressById(
                userId,
                data.addressId
            );

        const destination = address.coordinates;

        if (
            !destination ||
            !isValidCoordinates(
                destination.latitude,
                destination.longitude
            )
        ) {
            throw new BadRequestError(
                'Địa chỉ chưa có tọa độ hợp lệ',
                ERROR_CODES.INVALID_COORDINATES
            );
        }

        let store;

        if (data.storeId) {
            store = await storeService.getStoreById(
                data.storeId
            );

            const availability =
                await storeService.checkStoreAvailability(
                    store.id,
                    items
                );

            if (!availability.available) {
                throw new ConflictError(
                    'Cửa hàng không đủ tồn kho',
                    ERROR_CODES.INSUFFICIENT_STOCK
                );
            }

        } else {
            store =
                await storeService.findFulfillmentStore(
                    destination,
                    items
                );
        }

        const policy =
            await this.getShippingPolicy();

        const directDistance = haversineDistance(
            store.coordinates.latitude,

            store.coordinates.longitude,

            destination.latitude,

            destination.longitude
        );

        if (
            directDistance > store.deliveryRadiusKm ||
            directDistance > policy.maxDistanceKm
        ) {
            throw new BadRequestError(
                'Địa chỉ nằm ngoài phạm vi giao hàng',
                ERROR_CODES.DELIVERY_OUT_OF_RANGE
            );
        }

        const route = await this.estimateRoute(
            store.coordinates,
            destination,
            policy
        );

        const shippingFee =
            this.calculateShippingFee(
                route.distanceMeters,
                policy
            );

        const estimatedDurationSeconds =
            route.durationSeconds +
            policy.preparationMinutes * 60;

        return {
            storeId: store.id,

            storeName: store.name,

            addressId: address.id,

            distanceMeters: route.distanceMeters,

            distanceKm: route.distanceKm,

            shippingFee,

            estimatedDurationSeconds,

            estimatedDurationMinutes: Math.ceil(
                estimatedDurationSeconds / 60
            ),

            estimatedDeliveryAt: new Date(
                Date.now() +
                estimatedDurationSeconds * 1000
            ),

            source: route.source,

            currency: 'VND',

            origin: store.coordinates,

            destination
        };
    }

    // ==========================
    // CREATE DELIVERY
    // ==========================

    async createDelivery(
        order,
        estimate,
        options = {}
    ) {
        const session = options.session;

        if (!session || !session.inTransaction()) {
            throw new Error(
                'Active transaction is required'
            );
        }

        if (
            String(order.storeId) !==
                String(estimate.storeId) ||

            order.shippingFee !== estimate.shippingFee
        ) {
            throw new ConflictError(
                'Thông tin giao hàng không khớp đơn hàng'
            );
        }

        const existing = await Delivery.findOne({
            orderId: order._id
        })
            .session(session)
            .lean()
            .exec();

        if (existing) {
            return existing;
        }

        const delivery = new Delivery({
            orderId: order._id,

            storeId: order.storeId,

            trackingCode:
                generateTrackingCode(),

            provider: 'INTERNAL',

            distanceMeters:
                estimate.distanceMeters,

            estimatedDurationSeconds:
                estimate.estimatedDurationSeconds,

            shippingFee:
                estimate.shippingFee,

            estimatedDeliveryAt:
                estimate.estimatedDeliveryAt,

            status: DELIVERY_STATUS.PENDING
        });

        await delivery.save({ session });

        return delivery.toObject();
    }

    // ==========================
    // GET DELIVERY BY ORDER
    // ==========================

    async getDeliveryByOrder(orderId, actor) {
        const order = await Order.findById(orderId)
            .select('_id userId storeId status')
            .lean()
            .exec();

        if (!order) {
            throw new NotFoundError(
                'Không tìm thấy đơn hàng',
                ERROR_CODES.ORDER_NOT_FOUND
            );
        }

        this.assertOrderAccess(order, actor);

        const delivery = await Delivery.findOne({
            orderId
        })
            .lean()
            .exec();

        if (!delivery) {
            throw new NotFoundError(
                'Không tìm thấy thông tin giao hàng',
                ERROR_CODES.DELIVERY_NOT_FOUND
            );
        }

        return delivery;
    }

    // ==========================
    // ASSIGN DRIVER
    // ==========================

    async assignDriver(orderId, data, actor) {
        this.assertManager(actor);

        return mongoose.connection.transaction(
            async session => {
                const order = await Order.findOne({
                    _id: orderId,

                    status: {
                        $in: [
                            ORDER_STATUS.PACKED,
                            ORDER_STATUS.SHIPPING
                        ]
                    }
                })
                    .session(session)
                    .exec();

                if (!order) {
                    throw new ConflictError(
                        'Đơn hàng chưa sẵn sàng giao'
                    );
                }

                // Prevent concurrent cancellation.
                await Order.updateOne(
                    { _id: orderId },
                    { $inc: { __v: 1 } },
                    { session }
                );

                const delivery =
                    await Delivery.findOneAndUpdate(
                        {
                            orderId,

                            status: {
                                $in: [
                                    DELIVERY_STATUS.PENDING,
                                    DELIVERY_STATUS.ASSIGNED,
                                    DELIVERY_STATUS.FAILED
                                ]
                            }
                        },
                        {
                            $set: {
                                driverName:
                                    data.driverName,

                                driverPhone:
                                    data.driverPhone,

                                status:
                                    DELIVERY_STATUS.ASSIGNED
                            }
                        },
                        {
                            new: true,
                            session,
                            runValidators: true
                        }
                    )
                        .lean()
                        .exec();

                if (!delivery) {
                    throw new ConflictError(
                        'Không thể phân công người giao hàng'
                    );
                }

                return delivery;
            }
        );
    }

    // ==========================
    // UPDATE DRIVER LOCATION
    // ==========================

    async updateLocation(
        orderId,
        coordinates,
        actor
    ) {
        this.assertManager(actor);

        if (
            !coordinates ||
            !isValidCoordinates(
                coordinates.latitude,
                coordinates.longitude
            )
        ) {
            throw new BadRequestError(
                'Tọa độ không hợp lệ',
                ERROR_CODES.INVALID_COORDINATES
            );
        }

        const delivery =
            await Delivery.findOneAndUpdate(
                {
                    orderId,

                    status: {
                        $in: [
                            DELIVERY_STATUS.PICKED_UP,
                            DELIVERY_STATUS.IN_TRANSIT
                        ]
                    }
                },
                {
                    $set: {
                        currentLocation: toGeoJSONPoint(
                            coordinates.latitude,

                            coordinates.longitude
                        ),

                        lastLocationUpdatedAt:
                            new Date()
                    }
                },
                {
                    new: true,

                    runValidators: true
                }
            )
                .lean()
                .exec();

        if (!delivery) {
            throw new ConflictError(
                'Đơn hàng chưa trong quá trình giao'
            );
        }

        return {
            orderId: String(orderId),

            coordinates,

            updatedAt:
                delivery.lastLocationUpdatedAt
        };
    }

    // ==========================
    // TRANSITION DELIVERY STATUS
    // INTERNAL USE ONLY
    // ==========================

    async transitionStatus(
        orderId,
        nextStatus,
        data = {},
        options = {}
    ) {
        const session = options.session;

        if (!session || !session.inTransaction()) {
            throw new Error(
                'Active transaction is required'
            );
        }

        const delivery = await Delivery.findOne({
            orderId
        })
            .session(session)
            .exec();

        if (!delivery) {
            throw new NotFoundError(
                'Không tìm thấy thông tin giao hàng',
                ERROR_CODES.DELIVERY_NOT_FOUND
            );
        }

        if (delivery.status === nextStatus) {
            return delivery.toObject();
        }

        const allowed =
            DELIVERY_TRANSITIONS[delivery.status] || [];

        if (!allowed.includes(nextStatus)) {
            throw new ConflictError(
                'Không thể chuyển trạng thái giao hàng'
            );
        }

        delivery.status = nextStatus;

        if (nextStatus === DELIVERY_STATUS.PICKED_UP) {
            delivery.pickedUpAt = new Date();
        }

        if (nextStatus === DELIVERY_STATUS.DELIVERED) {
            delivery.deliveredAt = new Date();

            if (data.proofOfDelivery) {
                delivery.proofOfDelivery =
                    data.proofOfDelivery;
            }
        }

        if (nextStatus === DELIVERY_STATUS.FAILED) {
            delivery.failureReason =
                data.failureReason ||
                'Giao hàng không thành công';
        }

        await delivery.save({ session });

        return delivery.toObject();
    }

    // ==========================
    // GOOGLE MAPS ADDRESS SEARCH
    // ==========================

    async autocomplete(input, sessionToken) {
        return googleMaps.autocomplete(
            input,
            sessionToken
        );
    }

    async getPlaceDetails(placeId, sessionToken) {
        return googleMaps.getPlaceDetails(
            placeId,
            sessionToken
        );
    }

    async reverseGeocode(latitude, longitude) {
        return googleMaps.reverseGeocode(
            latitude,
            longitude
        );
    }
}

module.exports = new DeliveryService();
