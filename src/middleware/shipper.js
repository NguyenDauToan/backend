
'use strict';

const mongoose = require('mongoose');

const {
    User,
    ShipperProfile,
    Store,
    Delivery
} = require('../models');

const {
    ROLES,
    USER_STATUS,
    ERROR_CODES,
    DELIVERY_STATUS,
    ACTIVE_DELIVERY_STATUSES,
    SHIPPER_POLICY
} = require('../constants');

const {
    UnauthorizedError,
    ForbiddenError,
    NotFoundError,
    ConflictError,
    BadRequestError
} = require('../errors');

// ==========================================
// HELPERS
// ==========================================

function getAuthenticatedUserId(request) {

    const user = request.user;

    if (!user) {

        throw new UnauthorizedError(
            'Authentication required'
        );
    }

    const userId =
        user.userId ||
        user.id ||
        user._id ||
        user.sub;

    if (
        !userId ||
        !mongoose.isObjectIdOrHexString(userId)
    ) {

        throw new UnauthorizedError(
            'Invalid authenticated user'
        );
    }

    return String(userId);
}

function isSameId(first, second) {

    if (!first || !second) {
        return false;
    }

    return String(first) === String(second);
}

function getDeliveryId(request) {

    const deliveryId =
        request.params?.deliveryId ||
        request.params?.id;

    if (
        !deliveryId ||
        !mongoose.isObjectIdOrHexString(deliveryId)
    ) {

        throw new BadRequestError(
            'Invalid delivery ID'
        );
    }

    return String(deliveryId);
}

// ==========================================
// MULTI-ORDER CAPACITY HELPERS
// ==========================================

function getShipperCapacity(profile) {

    if (!profile) {

        throw new NotFoundError(
            'Shipper profile not found',
            ERROR_CODES.SHIPPER_PROFILE_NOT_FOUND
        );
    }

    const activeDeliveryIds =
        profile.activeDeliveryIds;

    const maxActiveDeliveries =
        profile.maxActiveDeliveries;

    if (!Array.isArray(activeDeliveryIds)) {

        throw new Error(
            'Shipper profile migration is incomplete'
        );
    }

    if (
        !Number.isSafeInteger(maxActiveDeliveries) ||

        maxActiveDeliveries <
            SHIPPER_POLICY.MIN_ACTIVE_DELIVERIES ||

        maxActiveDeliveries >
            SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES
    ) {

        throw new Error(
            'Invalid shipper delivery capacity'
        );
    }

    if (
        activeDeliveryIds.some(
            id => !mongoose.isObjectIdOrHexString(id)
        )
    ) {

        throw new Error(
            'Invalid active delivery ID'
        );
    }

    const normalizedIds =
        activeDeliveryIds.map(
            id => String(id)
        );

    const uniqueIds =
        new Set(normalizedIds);

    if (
        uniqueIds.size !== normalizedIds.length
    ) {

        throw new Error(
            'Duplicate active delivery IDs'
        );
    }

    const activeDeliveryCount =
        normalizedIds.length;

    if (
        activeDeliveryCount > maxActiveDeliveries
    ) {

        throw new Error(
            'Shipper delivery capacity exceeded'
        );
    }

    const remainingCapacity = Math.max(
        0,
        maxActiveDeliveries - activeDeliveryCount
    );

    return {

        activeDeliveryIds:
            normalizedIds,

        activeDeliveryCount,

        maxActiveDeliveries,

        remainingCapacity,

        isDelivering:
            activeDeliveryCount > 0,

        isFullCapacity:
            remainingCapacity === 0,

        canAcceptDelivery: Boolean(
            profile.isOnline &&
            profile.isAvailable &&
            remainingCapacity > 0
        )
    };
}

function hasActiveDelivery(
    profile,
    deliveryId
) {

    const capacity =
        getShipperCapacity(profile);

    return capacity.activeDeliveryIds.some(
        id => isSameId(id, deliveryId)
    );
}

// ==========================================
// REQUIRE SHIPPER PROFILE
// ==========================================

async function requireShipperProfile(
    request,
    reply
) {

    const userId =
        getAuthenticatedUserId(request);

    if (request.user.role !== ROLES.SHIPPER) {

        throw new ForbiddenError(
            'Shipper access required'
        );
    }

    // Parallel independent read queries.

    const [user, profile] = await Promise.all([

        User.findOne({

            _id: userId,

            role: ROLES.SHIPPER,

            status: USER_STATUS.ACTIVE,

            deletedAt: null

        })
            .select('_id role status')
            .lean()
            .exec(),

        ShipperProfile.findOne({

            userId

        })
            .select([
                '_id',
                'userId',
                'employeeCode',
                'storeId',
                'vehicleType',
                'licensePlate',
                'isOnline',
                'isAvailable',
                'activeDeliveryIds',
                'maxActiveDeliveries',
                'lastActiveAt',
                'lastOnlineAt',
                'lastOfflineAt'
            ].join(' '))
            .lean()
            .exec()
    ]);

    if (!user) {

        throw new ForbiddenError(
            'Shipper account is not active',
            ERROR_CODES.SHIPPER_NOT_ACTIVE
        );
    }

    if (!profile) {

        throw new NotFoundError(
            'Shipper profile not found',
            ERROR_CODES.SHIPPER_PROFILE_NOT_FOUND
        );
    }

    const capacity =
        getShipperCapacity(profile);

    // Consistent request property:
    // request.shipper

    request.shipper = {

        ...profile,

        ...capacity
    };
}

// ==========================================
// REQUIRE ACTIVE STORE
// ==========================================

async function requireActiveShipperStore(
    request,
    reply
) {

    if (!request.shipper) {

        await requireShipperProfile(
            request,
            reply
        );
    }

    const store = await Store.findOne({

        _id: request.shipper.storeId,

        isActive: true

    })
        .select(
            '_id name storeCode isActive'
        )
        .lean()
        .exec();

    if (!store) {

        throw new ForbiddenError(
            'Shipper store is not active',
            ERROR_CODES.SHIPPER_STORE_INACTIVE
        );
    }

    request.shipperStore = store;
}

// ==========================================
// REQUIRE AVAILABLE SHIPPER
// ==========================================

async function requireAvailableShipper(
    request,
    reply
) {

    if (!request.shipper) {

        await requireShipperProfile(
            request,
            reply
        );
    }

    const profile = request.shipper;

    // ======================================
    // CHECK ONLINE STATUS
    // ======================================

    if (!profile.isOnline) {

        throw new ForbiddenError(
            'Shipper is offline',
            ERROR_CODES.SHIPPER_OFFLINE
        );
    }

    // ======================================
    // CHECK AVAILABILITY
    // ======================================

    if (!profile.isAvailable) {

        throw new ForbiddenError(
            'Shipper is not accepting deliveries',
            ERROR_CODES.SHIPPER_NOT_AVAILABLE
        );
    }

    // ======================================
    // CHECK MULTI-ORDER CAPACITY
    // ======================================

    const capacity =
        getShipperCapacity(profile);

    if (capacity.isFullCapacity) {

        throw new ConflictError(
            `Shipper has reached the delivery limit (${capacity.activeDeliveryCount}/${capacity.maxActiveDeliveries})`,
            ERROR_CODES.SHIPPER_CAPACITY_EXCEEDED
        );
    }

    // ======================================
    // CHECK ACTIVE STORE
    // ======================================

    if (!request.shipperStore) {

        await requireActiveShipperStore(
            request,
            reply
        );
    }

    request.shipper = {

        ...profile,

        ...capacity
    };
}

// ==========================================
// REQUIRE OWN DELIVERY
// ==========================================

async function requireOwnDelivery(
    request,
    reply
) {

    if (!request.shipper) {

        await requireShipperProfile(
            request,
            reply
        );
    }

    const deliveryId =
        getDeliveryId(request);

    const delivery = await Delivery.findOne({

        _id: deliveryId,

        shipperId: request.shipper.userId

    })
        .select([
            '_id',
            'orderId',
            'storeId',
            'shipperId',
            'status',
            'acceptedAt',
            'pickedUpAt',
            'startedAt'
        ].join(' '))
        .lean()
        .exec();

    if (!delivery) {

        throw new NotFoundError(
            'Delivery not found'
        );
    }

    request.shipperDelivery = delivery;
}

// ==========================================
// REQUIRE ACTIVE DELIVERY
// ==========================================

async function requireActiveDelivery(
    request,
    reply
) {

    if (!request.shipper) {

        await requireShipperProfile(
            request,
            reply
        );
    }

    const deliveryId =
        getDeliveryId(request);

    if (
        !request.shipperDelivery ||

        !isSameId(
            request.shipperDelivery._id,
            deliveryId
        )
    ) {

        await requireOwnDelivery(
            request,
            reply
        );
    }

    const delivery =
        request.shipperDelivery;

    const profile =
        request.shipper;

    // ======================================
    // VERIFY DELIVERY OWNER
    // ======================================

    if (
        !isSameId(
            delivery.shipperId,
            profile.userId
        )
    ) {

        throw new NotFoundError(
            'Delivery not found'
        );
    }

    // ======================================
    // VERIFY DELIVERY STATUS
    // ======================================

    if (
        !ACTIVE_DELIVERY_STATUSES.includes(
            delivery.status
        )
    ) {

        throw new ConflictError(
            'Delivery is not active',
            ERROR_CODES.DELIVERY_INVALID_TRANSITION
        );
    }

    // ======================================
    // VERIFY STORE
    // ======================================

    if (
        !isSameId(
            delivery.storeId,
            profile.storeId
        )
    ) {

        throw new ForbiddenError(
            'Delivery belongs to another store',
            ERROR_CODES.SHIPPER_STORE_MISMATCH
        );
    }

    // ======================================
    // VERIFY MULTI-ORDER OWNERSHIP
    // ======================================

    if (
        !hasActiveDelivery(
            profile,
            delivery._id
        )
    ) {

        throw new ConflictError(
            'Delivery is not in the active delivery list',
            ERROR_CODES.DELIVERY_NOT_ASSIGNED
        );
    }
}

// ==========================================
// REQUIRE DELIVERY IN TRANSIT
// ==========================================

async function requireDeliveryInTransit(
    request,
    reply
) {

    await requireActiveDelivery(
        request,
        reply
    );

    if (
        request.shipperDelivery.status !==
        DELIVERY_STATUS.IN_TRANSIT
    ) {

        throw new ConflictError(
            'Delivery is not in transit',
            ERROR_CODES.DELIVERY_INVALID_TRANSITION
        );
    }
}

// ==========================================
// REQUIRE AVAILABLE DELIVERY
// ==========================================

async function requireAvailableDelivery(
    request,
    reply
) {

    await requireAvailableShipper(
        request,
        reply
    );

    const deliveryId =
        getDeliveryId(request);

    const delivery = await Delivery.findOne({

        _id: deliveryId,

        storeId: request.shipper.storeId

    })
        .select([
            '_id',
            'orderId',
            'storeId',
            'shipperId',
            'status',
            'availableAt'
        ].join(' '))
        .lean()
        .exec();

    if (!delivery) {

        throw new NotFoundError(
            'Delivery not found'
        );
    }

    // ======================================
    // CHECK DELIVERY AVAILABILITY
    // ======================================

    if (
        delivery.status !==
            DELIVERY_STATUS.AVAILABLE ||

        delivery.shipperId
    ) {

        throw new ConflictError(
            'Delivery is no longer available',
            ERROR_CODES.DELIVERY_NOT_AVAILABLE
        );
    }

    // ======================================
    // PREVENT DUPLICATE DELIVERY
    // ======================================

    if (
        hasActiveDelivery(
            request.shipper,
            delivery._id
        )
    ) {

        throw new ConflictError(
            'Delivery already exists in the active delivery list',
            ERROR_CODES.DELIVERY_NOT_AVAILABLE
        );
    }

    request.shipperDelivery = delivery;
}

// ==========================================
// REQUIRE FAILED DELIVERY
// ==========================================

async function requireFailedDelivery(
    request,
    reply
) {

    await requireOwnDelivery(
        request,
        reply
    );

    const delivery =
        request.shipperDelivery;

    const profile =
        request.shipper;

    if (
        delivery.status !==
        DELIVERY_STATUS.FAILED
    ) {

        throw new ConflictError(
            'Delivery is not failed',
            ERROR_CODES.DELIVERY_INVALID_TRANSITION
        );
    }

    if (
        !isSameId(
            delivery.storeId,
            profile.storeId
        )
    ) {

        throw new ForbiddenError(
            'Delivery belongs to another store',
            ERROR_CODES.SHIPPER_STORE_MISMATCH
        );
    }

    if (
        !hasActiveDelivery(
            profile,
            delivery._id
        )
    ) {

        throw new ConflictError(
            'Failed delivery is not in the active delivery list',
            ERROR_CODES.DELIVERY_NOT_ASSIGNED
        );
    }
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {

    requireShipperProfile,

    requireActiveShipperStore,

    requireAvailableShipper,

    requireOwnDelivery,

    requireActiveDelivery,

    requireDeliveryInTransit,

    requireAvailableDelivery,

    requireFailedDelivery
};
