
'use strict';

const mongoose = require('mongoose');

const {
    Delivery,
    Order,
    User,
    Store,
    AuditLog
} = require('../models');

const {
    ROLES,
    ERROR_CODES,
    ORDER_STATUS,
    ORDER_PAYMENT_STATUS,
    USER_STATUS,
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
    isValidCoordinates
} = require('../utils/geo');

const googleMaps = require(
    '../integrations/google-maps'
);

const deliveryRepository = require(
    '../repositories/delivery'
);

const shipperRepository = require(
    '../repositories/shipper'
);

const storeService = require('./store');

const addressService = require('./address');

const settingService = require('./setting');

const {
    createLogger
} = require('../utils/logger');

const logger = createLogger('delivery-service');

const {
    publishOrderUpdated,
    safePublish
} = require('../sockets/publisher');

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

async function publishDeliveryRealtime(
    orderId,
    delivery
) {
    await safePublish(logger, async () => {

        const order = await Order.findById(orderId)
            .select('_id userId status')
            .lean()
            .exec();

        if (!order || !delivery?.currentLocation) {
            return;
        }

        if (order.status !== ORDER_STATUS.SHIPPING) {
            return;
        }

        publishDeliveryLocation(
            order,
            delivery
        );
    });
}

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

    // ==========================================
    // DISABLE LEGACY MANAGER ASSIGNMENT
    // ==========================================

    async assignDriver(orderId, data, actor) {
        this.assertManager(actor);

        throw new ForbiddenError(
            'Shipper nội bộ tự nhận đơn của chi nhánh'
        );
    }

    async updateLocation(orderId, coordinates, actor) {
        throw new ForbiddenError(
            'Sử dụng chức năng cập nhật vị trí của Shipper'
        );
    }

    // ==========================================
    // VALIDATE DELIVERY ID
    // ==========================================

    assertDeliveryId(deliveryId) {

        if (!mongoose.isObjectIdOrHexString(deliveryId)) {

            throw new BadRequestError(
                'ID giao hàng không hợp lệ'
            );
        }
    }

    // ==========================================
    // GET SHIPPER CONTEXT
    // ==========================================

    async getShipperContext(actor, session = null) {

        if (
            actor?.role !== ROLES.SHIPPER ||
            !mongoose.isObjectIdOrHexString(actor.id)
        ) {
            throw new ForbiddenError(
                'Chỉ Shipper được phép thực hiện'
            );
        }

        const user = await User.findOne({

            _id: actor.id,

            role: ROLES.SHIPPER,

            status: USER_STATUS.ACTIVE,

            deletedAt: null

        })
            .select('_id fullName phone')
            .session(session)
            .lean()
            .exec();

        if (!user) {

            throw new ForbiddenError(
                'Tài khoản Shipper không hoạt động'
            );
        }

        const profile =
            await shipperRepository.findByUserId(
                user._id,

                { session }
            );

        if (!profile) {

            throw new NotFoundError(
                'Không tìm thấy hồ sơ Shipper'
            );
        }

        if (
            !Array.isArray(profile.activeDeliveryIds) ||

            !Number.isSafeInteger(
                profile.maxActiveDeliveries
            ) ||

            profile.maxActiveDeliveries < 1 ||

            profile.maxActiveDeliveries > 20
        ) {

            throw new ConflictError(
                'Hồ sơ Shipper chưa được cập nhật sức chứa hợp lệ'
            );
        }

        return {
            user,
            profile
        };
    }

    // ==========================================
    // VERIFY ACTIVE STORE
    // ==========================================

    async assertActiveStore(storeId, session = null) {

        const store = await Store.findOne({

            _id: storeId,

            isActive: true

        })
            .select('_id')
            .session(session)
            .lean()
            .exec();

        if (!store) {

            throw new ForbiddenError(
                'Chi nhánh đã ngừng hoạt động'
            );
        }
    }

    // ==========================================
    // VERIFY DISPATCHABLE ORDER
    // ==========================================

    assertDispatchableOrder(order) {

        if (
            order.status !== ORDER_STATUS.PACKED
        ) {

            throw new ConflictError(
                'Đơn hàng chưa sẵn sàng giao'
            );
        }

        if (
            !['COD', 'BANK_TRANSFER'].includes(
                order.paymentMethod
            ) ||

            ![
                ORDER_PAYMENT_STATUS.UNPAID,
                ORDER_PAYMENT_STATUS.PAID
            ].includes(order.paymentStatus) ||

            (
                order.paymentMethod === 'BANK_TRANSFER' &&

                order.paymentStatus !==
                ORDER_PAYMENT_STATUS.PAID
            )
        ) {

            throw new ConflictError(
                'Phương thức hoặc trạng thái thanh toán không hợp lệ'
            );
        }
    }

    // ==========================================
    // LOAD DELIVERY ORDER
    // ==========================================

    async loadDeliveryOrder(delivery, session) {

        const order = await Order.findOne({

            _id: delivery.orderId,

            storeId: delivery.storeId

        })
            .session(session)
            .exec();

        if (!order) {

            throw new ConflictError(
                'Dữ liệu đơn hàng và giao hàng không khớp'
            );
        }

        return order;
    }

    // ==========================================
    // VERIFY ACTIVE DELIVERY OWNERSHIP
    // ==========================================

    assertHeldDelivery(profile, deliveryId) {

        const exists =
            profile.activeDeliveryIds.some(
                id => String(id) === String(deliveryId)
            );

        if (!exists) {

            throw new ConflictError(
                'Đơn không nằm trong danh sách đang xử lý của Shipper'
            );
        }
    }

    // ==========================================
    // VERIFY DELIVERY UPDATE
    // ==========================================

    requireDeliveryChange(updated) {

        if (!updated) {

            throw new ConflictError(
                'Trạng thái giao hàng đã thay đổi. Vui lòng tải lại dữ liệu'
            );
        }

        return updated;
    }

    // ==========================================
    // RELEASE DELIVERY CAPACITY
    // ==========================================

    async clearDeliverySlot(
        userId,
        deliveryId,
        session
    ) {

        const profile =
            await shipperRepository.clearActiveDelivery(

                userId,

                deliveryId,

                { session }
            );

        if (!profile) {

            throw new ConflictError(
                'Dữ liệu suất nhận đơn không nhất quán'
            );
        }
    }

    // ==========================================
    // DELIVERY AUDIT LOG
    // ==========================================

    async auditDelivery(
        actor,
        before,
        after,
        action,
        session
    ) {

        await AuditLog.create([{

            userId: actor.id,

            role: actor.role,

            action,

            resource: 'Delivery',

            resourceId: after._id,

            oldData: {

                status: before.status,

                shipperId:
                    before.shipperId ?? null
            },

            newData: {

                status: after.status,

                shipperId:
                    after.shipperId ?? null
            },

            status: 'SUCCESS'

        }], { session });
    }

    // ==========================================
    // REALTIME ORDER UPDATE
    // ==========================================

    async publishOrderChange(orderId) {

        await safePublish(logger, async () => {

            const order =
                await Order.findById(orderId)

                    .select(
                        '_id userId orderCode status ' +
                        'paymentStatus totalAmount updatedAt'
                    )

                    .lean()
                    .exec();

            if (order) {

                await publishOrderUpdated(order);
            }
        });
    }

    // ==========================================
    // GET AVAILABLE DELIVERIES
    // ==========================================

    async getAvailableDeliveries(query, actor) {

        const { profile } =
            await this.getShipperContext(actor);

        await this.assertActiveStore(
            profile.storeId
        );

        // Không trả thông tin cá nhân khách hàng
        // khi Shipper chưa nhận đơn.

        return deliveryRepository.findAvailableByStore(

            profile.storeId,

            {
                page: query?.page ?? 1,

                limit: query?.limit ?? 20,

                select:
                    '_id orderId storeId trackingCode status ' +
                    'distanceMeters estimatedDurationSeconds ' +
                    'shippingFee availableAt estimatedDeliveryAt'
            }
        );
    }

    // ==========================================
    // GET MY ACTIVE DELIVERIES
    // ==========================================

    async getMyActiveDeliveries(actor) {

        const { user } =
            await this.getShipperContext(actor);

        // Bao gồm đơn giao thất bại đang chờ trả hàng.

        return deliveryRepository
            .findUnresolvedByShipperId(user._id);
    }

    // ==========================================
    // GET MY DELIVERY DETAIL
    // ==========================================

    async getMyDelivery(deliveryId, actor) {

        this.assertDeliveryId(deliveryId);

        const { user, profile } =
            await this.getShipperContext(actor);

        const delivery =
            await deliveryRepository.findOwnedDelivery(

                deliveryId,

                user._id
            );

        if (!delivery) {

            throw new NotFoundError(
                'Không tìm thấy đơn giao của bạn'
            );
        }

        const active = (

            profile.activeDeliveryIds.some(
                id => String(id) === String(delivery._id)
            ) &&

            String(profile.storeId) ===
            String(delivery.storeId) &&

            [
                DELIVERY_STATUS.ASSIGNED,

                DELIVERY_STATUS.PICKED_UP,

                DELIVERY_STATUS.IN_TRANSIT,

                DELIVERY_STATUS.FAILED

            ].includes(delivery.status)
        );

        const selection =

            '_id orderCode status paymentMethod ' +
            'paymentStatus totalAmount' +

            (
                active
                    ? ' shippingAddress items'
                    : ''
            );

        const order = await Order.findOne({

            _id: delivery.orderId,

            storeId: delivery.storeId

        })
            .select(selection)
            .lean()
            .exec();

        if (!order) {

            throw new NotFoundError(
                'Không tìm thấy đơn hàng'
            );
        }

        return {
            delivery,
            order
        };
    }

    // ==========================================
    // ACCEPT DELIVERY
    // ==========================================

    async acceptDelivery(deliveryId, actor) {

        this.assertDeliveryId(deliveryId);

        return mongoose.connection.transaction(

            async session => {

                const { user, profile } =
                    await this.getShipperContext(
                        actor,
                        session
                    );

                const delivery =
                    await deliveryRepository.findOne({

                        _id: deliveryId,

                        storeId: profile.storeId

                    }, { session });

                if (!delivery) {

                    throw new NotFoundError(
                        'Không tìm thấy đơn giao của chi nhánh'
                    );
                }

                // Chống nhận trùng khi App gửi lại request.

                if (

                    delivery.status ===
                    DELIVERY_STATUS.ASSIGNED &&

                    String(delivery.shipperId) ===
                    String(user._id)
                ) {

                    this.assertHeldDelivery(
                        profile,
                        delivery._id
                    );

                    return delivery;
                }

                if (

                    delivery.status !==
                    DELIVERY_STATUS.AVAILABLE ||

                    delivery.shipperId
                ) {

                    throw new ConflictError(
                        'Đơn giao không còn khả dụng'
                    );
                }

                if (
                    !profile.isOnline ||
                    !profile.isAvailable
                ) {

                    throw new ForbiddenError(
                        'Shipper cần online và bật chế độ nhận đơn'
                    );
                }

                // Kiểm tra sức chứa nhiều đơn.

                if (

                    profile.activeDeliveryIds.length >=

                    profile.maxActiveDeliveries
                ) {

                    throw new ConflictError(
                        'Đã đạt giới hạn số đơn đang xử lý'
                    );
                }

                await this.assertActiveStore(
                    profile.storeId,
                    session
                );

                const order =
                    await this.loadDeliveryOrder(
                        delivery,
                        session
                    );

                this.assertDispatchableOrder(order);

                // Atomic update: giữ một suất nhận đơn.

                const claimed =
                    await shipperRepository.claimActiveDelivery(

                        user._id,

                        profile.storeId,

                        delivery._id,

                        { session }
                    );

                if (!claimed) {

                    throw new ConflictError(
                        'Shipper không thể nhận thêm đơn'
                    );
                }

                // Atomic update: nhận đơn AVAILABLE.

                const updated =
                    this.requireDeliveryChange(

                        await deliveryRepository.acceptDelivery(

                            delivery._id,

                            profile.storeId,

                            user._id,

                            {
                                name: user.fullName,

                                phone:
                                    user.phone ?? null
                            },

                            { session }
                        )
                    );

                await this.auditDelivery(

                    actor,

                    delivery,

                    updated,

                    'SHIPPER_DELIVERY_ACCEPTED',

                    session
                );

                return updated;
            }
        );
    }

    // ==========================================
    // OWNED DELIVERY TRANSACTION
    // ==========================================

    async mutateOwnedDelivery(
        deliveryId,
        actor,
        action,
        mutate
    ) {

        this.assertDeliveryId(deliveryId);

        const result =
            await mongoose.connection.transaction(

                async session => {

                    const { user, profile } =
                        await this.getShipperContext(
                            actor,
                            session
                        );

                    const delivery =
                        await deliveryRepository.findOwnedDelivery(

                            deliveryId,

                            user._id,

                            { session }
                        );

                    if (!delivery) {

                        throw new NotFoundError(
                            'Không tìm thấy đơn giao của bạn'
                        );
                    }

                    if (

                        String(delivery.storeId) !==

                        String(profile.storeId)
                    ) {

                        throw new ForbiddenError(
                            'Đơn giao khác chi nhánh'
                        );
                    }

                    this.assertHeldDelivery(
                        profile,
                        delivery._id
                    );

                    const order =
                        await this.loadDeliveryOrder(
                            delivery,
                            session
                        );

                    const result = await mutate({

                        delivery,

                        order,

                        user,

                        profile,

                        session
                    });

                    await this.auditDelivery(

                        actor,

                        delivery,

                        result.delivery,

                        action,

                        session
                    );

                    return {

                        delivery: result.delivery,

                        orderId: order._id,

                        orderChanged:
                            Boolean(result.orderChanged)
                    };
                }
            );

        // Chỉ publish sau khi transaction commit.

        if (result.orderChanged) {

            await this.publishOrderChange(
                result.orderId
            );
        }

        return result.delivery;
    }

    // ==========================================
    // RELEASE DELIVERY
    // ==========================================

    async releaseDelivery(deliveryId, actor) {

        return this.mutateOwnedDelivery(

            deliveryId,

            actor,

            'SHIPPER_DELIVERY_RELEASED',

            async ({
                delivery,
                order,
                user,
                session
            }) => {

                if (
                    order.status !==
                    ORDER_STATUS.PACKED
                ) {

                    throw new ConflictError(
                        'Chỉ được bỏ nhận đơn trước khi lấy hàng'
                    );
                }

                const updated =
                    this.requireDeliveryChange(

                        await deliveryRepository.releaseDelivery(

                            delivery._id,

                            user._id,

                            { session }
                        )
                    );

                await this.clearDeliverySlot(

                    user._id,

                    delivery._id,

                    session
                );

                // Đơn vẫn PACKED, không hoàn tồn kho.
                // Shipper khác có thể nhận lại.

                return {
                    delivery: updated
                };
            }
        );
    }

    // ==========================================
    // PICKUP DELIVERY
    // ==========================================

    async pickupDelivery(deliveryId, actor) {

        return this.mutateOwnedDelivery(

            deliveryId,

            actor,

            'SHIPPER_DELIVERY_PICKED_UP',

            async ({
                delivery,
                order,
                user,
                session
            }) => {

                this.assertDispatchableOrder(order);

                const updated =
                    this.requireDeliveryChange(

                        await deliveryRepository.pickupDelivery(

                            delivery._id,

                            user._id,

                            { session }
                        )
                    );

                // Lazy require tránh circular dependency.

                const orderService =
                    require('./order');

                // Chỉ trừ kho khi lấy hàng thực tế.

                for (const item of order.items) {

                    await orderService.changeInventory({

                        order,

                        item,

                        type: 'SALE',

                        actorId: user._id,

                        session
                    });
                }

                order.status =
                    ORDER_STATUS.SHIPPING;

                order.shippedAt =
                    updated.pickedUpAt;

                await order.save({ session });

                return {

                    delivery: updated,

                    orderChanged: true
                };
            }
        );
    }

    // ==========================================
    // START DELIVERY
    // ==========================================

    async startDelivery(deliveryId, actor) {

        return this.mutateOwnedDelivery(

            deliveryId,

            actor,

            'SHIPPER_DELIVERY_STARTED',

            async ({
                delivery,
                order,
                user,
                session
            }) => {

                if (
                    order.status !==
                    ORDER_STATUS.SHIPPING
                ) {

                    throw new ConflictError(
                        'Đơn chưa trong quá trình giao'
                    );
                }

                const updated =
                    this.requireDeliveryChange(

                        await deliveryRepository.startDelivery(

                            delivery._id,

                            user._id,

                            { session }
                        )
                    );

                return {
                    delivery: updated
                };
            }
        );
    }

    // ==========================================
    // COMPLETE DELIVERY
    // ==========================================

    async completeDelivery(
        deliveryId,
        data,
        actor
    ) {

        if (

            !data ||

            typeof data !== 'object' ||

            Array.isArray(data)
        ) {

            throw new BadRequestError(
                'Dữ liệu xác nhận giao hàng không hợp lệ'
            );
        }

        // Ảnh bằng chứng sẽ được tích hợp
        // cùng nghiệp vụ kiểm tra quyền upload.

        if (data.proofOfDelivery != null) {

            throw new BadRequestError(
                'Chưa hỗ trợ ảnh bằng chứng giao hàng'
            );
        }

        const details = {};

        for (const [field, max] of [

            ['recipientName', 100],

            ['deliveryNote', 1000]

        ]) {

            if (data[field] != null) {

                if (

                    typeof data[field] !== 'string' ||

                    data[field].length > max
                ) {

                    throw new BadRequestError(
                        'Thông tin giao hàng không hợp lệ'
                    );
                }

                details[field] =
                    data[field].trim();
            }
        }

        return this.mutateOwnedDelivery(

            deliveryId,

            actor,

            'SHIPPER_DELIVERY_COMPLETED',

            async ({
                delivery,
                order,
                user,
                session
            }) => {

                const report = {
                    ...details
                };

                if (
                    order.status !==
                    ORDER_STATUS.SHIPPING
                ) {

                    throw new ConflictError(
                        'Đơn chưa trong quá trình giao'
                    );
                }

                // ==================================
                // VALIDATE COD
                // ==================================

                if (
                    order.paymentMethod === 'COD'
                ) {

                    if (![

                        ORDER_PAYMENT_STATUS.UNPAID,

                        ORDER_PAYMENT_STATUS.PAID

                    ].includes(order.paymentStatus)) {

                        throw new ConflictError(
                            'Trạng thái thanh toán COD không hợp lệ'
                        );
                    }

                    const expected =

                        order.paymentStatus ===
                            ORDER_PAYMENT_STATUS.PAID

                            ? 0

                            : order.totalAmount;

                    if (

                        !Number.isSafeInteger(expected) ||

                        expected < 0 ||

                        !Number.isSafeInteger(
                            data.codCollectedAmount
                        ) ||

                        data.codCollectedAmount !== expected
                    ) {

                        throw new BadRequestError(

                            'Số tiền COD đã thu phải bằng số tiền cần thu',

                            ERROR_CODES.INVALID_PAYMENT_AMOUNT
                        );
                    }

                    report.codCollectedAmount =
                        expected;

                } else if (

                    order.paymentMethod ===
                    'BANK_TRANSFER' &&

                    order.paymentStatus ===
                    ORDER_PAYMENT_STATUS.PAID
                ) {

                    if (

                        data.codCollectedAmount !==
                        undefined &&

                        data.codCollectedAmount !== 0
                    ) {

                        throw new BadRequestError(
                            'Đơn chuyển khoản không được báo thu COD'
                        );
                    }

                } else {

                    throw new ConflictError(
                        'Đơn chưa thanh toán hợp lệ'
                    );
                }

                // ==================================
                // COMPLETE DELIVERY TRANSACTION
                // ==================================

                const updated =
                    this.requireDeliveryChange(

                        await deliveryRepository.completeDelivery(

                            delivery._id,

                            user._id,

                            report,

                            { session }
                        )
                    );

                order.status =
                    ORDER_STATUS.DELIVERED;

                order.deliveredAt =
                    updated.deliveredAt;

                // Không tự xác nhận paymentStatus PAID.
                // Manager phải đối soát COD.

                await order.save({ session });

                // Giải phóng một suất nhận đơn.

                await this.clearDeliverySlot(

                    user._id,

                    delivery._id,

                    session
                );

                return {

                    delivery: updated,

                    orderChanged: true
                };
            }
        );
    }

    // ==========================================
    // FAILED DELIVERY
    // ==========================================

    async failDelivery(
        deliveryId,
        data,
        actor
    ) {

        if (

            typeof data?.failureReason !== 'string' ||

            !data.failureReason.trim() ||

            data.failureReason.length > 1000
        ) {

            throw new BadRequestError(
                'Phải nhập lý do giao hàng thất bại'
            );
        }

        return this.mutateOwnedDelivery(

            deliveryId,

            actor,

            'SHIPPER_DELIVERY_FAILED',

            async ({
                delivery,
                order,
                user,
                session
            }) => {

                if (
                    order.status !==
                    ORDER_STATUS.SHIPPING
                ) {

                    throw new ConflictError(
                        'Đơn chưa trong quá trình giao'
                    );
                }

                const updated =
                    this.requireDeliveryChange(

                        await deliveryRepository.failDelivery(

                            delivery._id,

                            user._id,

                            data.failureReason.trim(),

                            { session }
                        )
                    );

                // Chưa hoàn kho.
                // Chưa giải phóng suất nhận đơn.
                // Manager phải xác nhận nhận lại hàng.

                return {
                    delivery: updated
                };
            }
        );
    }

    // ==========================================
    // INTERNAL DELIVERY TRANSITION
    // ==========================================

    async transitionStatus(
        orderId,
        nextStatus,
        data = {},
        options = {}
    ) {

        const { session } = options;

        if (!session?.inTransaction()) {

            throw new Error(
                'Active transaction is required'
            );
        }

        // Manager không được bỏ qua
        // quy trình giao hàng của Shipper.

        if (![

            DELIVERY_STATUS.AVAILABLE,

            DELIVERY_STATUS.CANCELLED

        ].includes(nextStatus)) {

            throw new ConflictError(
                'Trạng thái này phải được xử lý qua nghiệp vụ Shipper'
            );
        }

        const delivery =
            await deliveryRepository.findByOrderId(

                orderId,

                { session }
            );

        if (!delivery) {

            throw new NotFoundError(
                'Không tìm thấy thông tin giao hàng'
            );
        }

        if (delivery.status === nextStatus) {

            return delivery;
        }

        // Mở đơn cho Shipper nhận.

        if (
            nextStatus ===
            DELIVERY_STATUS.AVAILABLE
        ) {

            await this.assertActiveStore(
                delivery.storeId,
                session
            );

            return this.requireDeliveryChange(

                await deliveryRepository.markAvailable(

                    delivery._id,

                    delivery.storeId,

                    { session }
                )
            );
        }

        // Hủy đơn trước khi lấy hàng.

        const updated =
            this.requireDeliveryChange(

                await deliveryRepository.cancelBeforePickup(

                    delivery._id,

                    { session }
                )
            );

        if (delivery.shipperId) {

            await this.clearDeliverySlot(

                delivery.shipperId,

                delivery._id,

                session
            );
        }

        return updated;
    }

    // ==========================================
    // CONFIRM FAILED DELIVERY RETURN
    // ==========================================

    async confirmFailedReturn(
        orderId,
        options = {}
    ) {

        const { session } = options;

        if (!session?.inTransaction()) {

            throw new Error(
                'Active transaction is required'
            );
        }

        const delivery =
            await deliveryRepository.findByOrderId(

                orderId,

                { session }
            );

        if (

            !delivery ||

            delivery.status !==
            DELIVERY_STATUS.FAILED ||

            !delivery.shipperId ||

            !delivery.pickedUpAt
        ) {

            throw new ConflictError(
                'Shipper phải báo giao thất bại trước khi hoàn hàng'
            );
        }

        const updated =
            this.requireDeliveryChange(

                await deliveryRepository.cancelAfterReturn(

                    delivery._id,

                    delivery.shipperId,

                    { session }
                )
            );

        await this.clearDeliverySlot(

            delivery.shipperId,

            delivery._id,

            session
        );

        // Order Service sẽ hoàn tồn kho
        // trong cùng transaction.

        return updated;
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
