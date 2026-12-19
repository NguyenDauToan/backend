
'use strict';

const BaseRepository = require('./base');

const {
    Delivery
} = require('../models');

const {
    DELIVERY_STATUS,
    ACTIVE_DELIVERY_STATUSES,
    SHIPPER_POLICY
} = require('../constants');

const {
    isValidObjectId,
    toObjectId
} = require('../utils/objectId');

const {
    isValidCoordinates
} = require('../utils/geo');

class DeliveryRepository extends BaseRepository {

    constructor() {
        super(Delivery);
    }

    assertId(id, name = 'ID') {
        if (!isValidObjectId(id)) {
            throw new TypeError(`Invalid ${name}`);
        }
    }

    assertTransaction(options = {}) {
        if (
            !options.session ||
            !options.session.inTransaction()
        ) {
            throw new Error(
                'An active MongoDB transaction is required'
            );
        }
    }

    // ==========================================
    // FIND DELIVERY
    // ==========================================

    async findByOrderId(orderId, options = {}) {
        this.assertId(orderId, 'orderId');

        return this.findOne(
            { orderId },
            options
        );
    }

    async findByTrackingCode(
        trackingCode,
        options = {}
    ) {
        if (
            typeof trackingCode !== 'string' ||
            !trackingCode.trim()
        ) {
            throw new TypeError(
                'Invalid trackingCode'
            );
        }

        return this.findOne(
            {
                trackingCode: trackingCode
                    .trim()
                    .toUpperCase()
            },
            options
        );
    }

    async findByShipperId(
        shipperId,
        options = {}
    ) {
        this.assertId(shipperId, 'shipperId');

        return this.paginate(
            { shipperId },
            options
        );
    }

    async findOwnedDelivery(
        deliveryId,
        shipperId,
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');
        this.assertId(shipperId, 'shipperId');

        return this.findOne(
            {
                _id: deliveryId,
                shipperId
            },
            options
        );
    }


    async findActiveByShipperId(
        shipperId,
        options = {}
    ) {

        this.assertId(shipperId, 'shipperId');

        return this.findMany(
            {
                shipperId,

                status: {
                    $in: ACTIVE_DELIVERY_STATUSES
                }
            },
            {
                ...options,

                skip: 0,

                limit:
                    SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES,

                sort: {
                    acceptedAt: 1,
                    _id: 1
                }
            }
        );
    }


    async findUnresolvedByShipperId(
        shipperId,
        options = {}
    ) {

        this.assertId(shipperId, 'shipperId');

        return this.findMany(
            {
                shipperId,

                status: {
                    $in: [
                        ...ACTIVE_DELIVERY_STATUSES,
                        DELIVERY_STATUS.FAILED
                    ]
                }
            },
            {
                ...options,

                skip: 0,

                limit:
                    SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES,

                sort: {
                    acceptedAt: 1,
                    _id: 1
                }
            }
        );
    }

    async countActiveByShipperId(
        shipperId,
        options = {}
    ) {

        this.assertId(shipperId, 'shipperId');

        return this.count(
            {
                shipperId,

                status: {
                    $in: ACTIVE_DELIVERY_STATUSES
                }
            },
            options
        );
    }

    async countFailedByShipperId(
        shipperId,
        options = {}
    ) {

        this.assertId(shipperId, 'shipperId');

        return this.count(
            {
                shipperId,

                status:
                    DELIVERY_STATUS.FAILED
            },
            options
        );
    }

    async countUnresolvedByShipperId(
        shipperId,
        options = {}
    ) {
        this.assertId(shipperId, 'shipperId');

        return this.count(
            {
                shipperId,

                status: {
                    $in: [
                        ...ACTIVE_DELIVERY_STATUSES,
                        DELIVERY_STATUS.FAILED
                    ]
                }
            },
            options
        );
    }
    // ==========================================
    // UNRESOLVED DELIVERY
    // ==========================================

    async hasUnresolvedDelivery(
        shipperId,
        options = {}
    ) {
        this.assertId(shipperId, 'shipperId');

        return this.exists(
            {
                shipperId,

                status: {
                    $in: [
                        ...ACTIVE_DELIVERY_STATUSES,
                        DELIVERY_STATUS.FAILED
                    ]
                }
            },
            options
        );
    }

    // ==========================================
    // AVAILABLE DELIVERIES
    // ==========================================

    async findAvailableByStore(
        storeId,
        options = {}
    ) {
        this.assertId(storeId, 'storeId');

        return this.paginate(
            {
                storeId,
                shipperId: null,
                status: DELIVERY_STATUS.AVAILABLE
            },
            {
                ...options,

                sort: {
                    availableAt: 1,
                    _id: 1
                }
            }
        );
    }

    async countAvailableByStore(
        storeId,
        options = {}
    ) {
        this.assertId(storeId, 'storeId');

        return this.count(
            {
                storeId,
                shipperId: null,
                status: DELIVERY_STATUS.AVAILABLE
            },
            options
        );
    }

    // ==========================================
    // PUBLISH AVAILABLE DELIVERY
    // ==========================================

    async markAvailable(
        deliveryId,
        storeId,
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');
        this.assertId(storeId, 'storeId');

        this.assertTransaction(options);

        return this.updateOne(
            {
                _id: deliveryId,
                storeId,
                shipperId: null,
                status: DELIVERY_STATUS.PENDING
            },
            {
                $set: {
                    status: DELIVERY_STATUS.AVAILABLE,
                    availableAt: new Date()
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // ACCEPT DELIVERY
    // ==========================================

    async acceptDelivery(
        deliveryId,
        storeId,
        shipperId,
        driver = {},
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');
        this.assertId(storeId, 'storeId');
        this.assertId(shipperId, 'shipperId');

        this.assertTransaction(options);

        return this.updateOne(
            {
                _id: deliveryId,
                storeId,
                shipperId: null,
                status: DELIVERY_STATUS.AVAILABLE
            },
            {
                $set: {
                    shipperId,
                    status: DELIVERY_STATUS.ASSIGNED,
                    driverName: driver.name ?? null,
                    driverPhone: driver.phone ?? null,
                    acceptedAt: new Date()
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // RELEASE DELIVERY
    // ==========================================

    async releaseDelivery(
        deliveryId,
        shipperId,
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');
        this.assertId(shipperId, 'shipperId');

        this.assertTransaction(options);

        const now = new Date();

        return this.updateOne(
            {
                _id: deliveryId,
                shipperId,
                status: DELIVERY_STATUS.ASSIGNED,
                pickedUpAt: null
            },
            {
                $set: {
                    shipperId: null,
                    driverName: null,
                    driverPhone: null,

                    status: DELIVERY_STATUS.AVAILABLE,

                    availableAt: now,
                    releasedAt: now,
                    acceptedAt: null,

                    lastLocationUpdatedAt: null
                },

                $unset: {
                    currentLocation: 1
                },

                $inc: {
                    releaseCount: 1,
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // PICKUP DELIVERY
    // ==========================================

    async pickupDelivery(
        deliveryId,
        shipperId,
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');
        this.assertId(shipperId, 'shipperId');

        this.assertTransaction(options);

        return this.updateOne(
            {
                _id: deliveryId,
                shipperId,
                status: DELIVERY_STATUS.ASSIGNED,
                pickedUpAt: null
            },
            {
                $set: {
                    status: DELIVERY_STATUS.PICKED_UP,
                    pickedUpAt: new Date()
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // START DELIVERY
    // ==========================================

    async startDelivery(
        deliveryId,
        shipperId,
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');
        this.assertId(shipperId, 'shipperId');

        this.assertTransaction(options);

        return this.updateOne(
            {
                _id: deliveryId,
                shipperId,
                status: DELIVERY_STATUS.PICKED_UP,

                pickedUpAt: {
                    $type: 'date'
                }
            },
            {
                $set: {
                    status: DELIVERY_STATUS.IN_TRANSIT,
                    startedAt: new Date()
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // COMPLETE DELIVERY
    // ==========================================

    async completeDelivery(
        deliveryId,
        shipperId,
        data = {},
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');
        this.assertId(shipperId, 'shipperId');

        this.assertTransaction(options);

        const now = new Date();

        const update = {
            status: DELIVERY_STATUS.DELIVERED,
            deliveredAt: now
        };

        const allowedFields = [
            'proofOfDelivery',
            'recipientName',
            'deliveryNote'
        ];

        for (const field of allowedFields) {
            if (Object.hasOwn(data, field)) {
                update[field] = data[field];
            }
        }

        if (
            Object.hasOwn(data, 'codCollectedAmount')
        ) {
            if (
                !Number.isSafeInteger(
                    data.codCollectedAmount
                ) ||
                data.codCollectedAmount < 0
            ) {
                throw new TypeError(
                    'Invalid COD amount'
                );
            }

            update.codCollectedAmount =
                data.codCollectedAmount;

            update.codReportedAt = now;
        }

        return this.updateOne(
            {
                _id: deliveryId,
                shipperId,
                status: DELIVERY_STATUS.IN_TRANSIT,
                codReconciledAt: null
            },
            {
                $set: update,
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // FAILED DELIVERY
    // ==========================================

    async failDelivery(
        deliveryId,
        shipperId,
        failureReason,
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');
        this.assertId(shipperId, 'shipperId');

        this.assertTransaction(options);

        if (
            typeof failureReason !== 'string' ||
            !failureReason.trim() ||
            failureReason.length > 1000
        ) {
            throw new TypeError(
                'Invalid failureReason'
            );
        }

        return this.updateOne(
            {
                _id: deliveryId,
                shipperId,

                status: {
                    $in: [
                        DELIVERY_STATUS.PICKED_UP,
                        DELIVERY_STATUS.IN_TRANSIT
                    ]
                }
            },
            {
                $set: {
                    status: DELIVERY_STATUS.FAILED,
                    failureReason: failureReason.trim(),
                    failedAt: new Date()
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // CANCEL BEFORE PICKUP
    // ==========================================

    async cancelBeforePickup(
        deliveryId,
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');

        this.assertTransaction(options);

        return this.updateOne(
            {
                _id: deliveryId,

                status: {
                    $in: [
                        DELIVERY_STATUS.PENDING,
                        DELIVERY_STATUS.AVAILABLE,
                        DELIVERY_STATUS.ASSIGNED
                    ]
                },

                pickedUpAt: null
            },
            {
                $set: {
                    status: DELIVERY_STATUS.CANCELLED,
                    cancelledAt: new Date()
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // CONFIRM FAILED DELIVERY RETURN
    // ==========================================

    async cancelAfterReturn(
        deliveryId,
        shipperId,
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');
        this.assertId(shipperId, 'shipperId');

        this.assertTransaction(options);

        return this.updateOne(
            {
                _id: deliveryId,
                shipperId,
                status: DELIVERY_STATUS.FAILED
            },
            {
                $set: {
                    status: DELIVERY_STATUS.CANCELLED,
                    cancelledAt: new Date()
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // GPS LOCATION
    // ==========================================


    async updateLocation(
        deliveryId,
        shipperId,
        coordinates,
        recordedAt = new Date(),
        options = {}
    ) {

        this.assertId(deliveryId, 'deliveryId');
        this.assertId(shipperId, 'shipperId');

        const {
            latitude,
            longitude
        } = coordinates || {};

        if (
            !Number.isFinite(latitude) ||

            !Number.isFinite(longitude) ||

            !isValidCoordinates(
                latitude,
                longitude
            )
        ) {

            throw new TypeError(
                'Invalid GPS coordinates'
            );
        }

        if (
            !(recordedAt instanceof Date) ||

            !Number.isFinite(
                recordedAt.getTime()
            )
        ) {

            throw new TypeError(
                'Invalid recordedAt'
            );
        }

        const now = Date.now();

        const MAX_FUTURE_OFFSET_MS = 30000;

        const MAX_LOCATION_AGE_MS = 300000;

        if (
            recordedAt.getTime() >
            now + MAX_FUTURE_OFFSET_MS
        ) {

            throw new TypeError(
                'GPS timestamp is in the future'
            );
        }

        if (
            recordedAt.getTime() <
            now - MAX_LOCATION_AGE_MS
        ) {

            throw new TypeError(
                'GPS timestamp is too old'
            );
        }

        return this.updateOne(
            {
                _id: deliveryId,

                shipperId,

                status: {
                    $in: [
                        DELIVERY_STATUS.PICKED_UP,
                        DELIVERY_STATUS.IN_TRANSIT
                    ]
                },

                acceptedAt: {
                    $lte: recordedAt
                },

                pickedUpAt: {
                    $lte: recordedAt
                },

                $or: [
                    {
                        lastLocationUpdatedAt: null
                    },
                    {
                        lastLocationUpdatedAt: {
                            $lt: recordedAt
                        }
                    }
                ]
            },
            {
                $set: {

                    currentLocation: {
                        type: 'Point',

                        coordinates: [
                            longitude,
                            latitude
                        ]
                    },

                    lastLocationUpdatedAt:
                        recordedAt
                },

                $inc: {
                    __v: 1
                }
            },
            options
        );
    }


    // ==========================================
    // COD RECONCILIATION
    // ==========================================

    async findPendingCod(
        storeId,
        options = {}
    ) {
        this.assertId(storeId, 'storeId');

        return this.paginate(
            {
                storeId,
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
                ...options,

                sort: {
                    codReportedAt: -1,
                    _id: -1
                }
            }
        );
    }

    async reconcileCod(
        deliveryId,
        managerId,
        expectedAmount,
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');
        this.assertId(managerId, 'managerId');

        this.assertTransaction(options);

        if (
            !Number.isSafeInteger(expectedAmount) ||
            expectedAmount <= 0
        ) {
            throw new TypeError(
                'Invalid COD reconciliation amount'
            );
        }

        return this.updateOne(
            {
                _id: deliveryId,

                status: DELIVERY_STATUS.DELIVERED,

                codCollectedAmount: expectedAmount,

                codReportedAt: {
                    $type: 'date'
                },

                codReconciledAt: null
            },
            {
                $set: {
                    codReconciledAt: new Date(),
                    codReconciledBy: managerId
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // SHIPPER HISTORY
    // ==========================================

    async getHistory(
        shipperId,
        filters = {},
        options = {}
    ) {
        this.assertId(shipperId, 'shipperId');

        const historyStatuses = [
            DELIVERY_STATUS.DELIVERED,
            DELIVERY_STATUS.FAILED,
            DELIVERY_STATUS.CANCELLED
        ];

        const filter = {
            shipperId,

            status: {
                $in: historyStatuses
            }
        };

        if (filters.status) {
            if (
                !historyStatuses.includes(
                    filters.status
                )
            ) {
                throw new TypeError(
                    'Invalid history status'
                );
            }

            filter.status = filters.status;
        }

        if (filters.from || filters.to) {
            filter.createdAt = {};

            if (filters.from) {
                filter.createdAt.$gte =
                    filters.from;
            }

            if (filters.to) {
                filter.createdAt.$lt =
                    filters.to;
            }
        }

        return this.paginate(
            filter,
            {
                ...options,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    // ==========================================
    // SHIPPER STATISTICS
    // ==========================================

    async getStatistics(
        shipperId,
        filters = {},
        options = {}
    ) {
        this.assertId(shipperId, 'shipperId');

        const match = {
            shipperId: toObjectId(shipperId)
        };

        if (filters.from || filters.to) {
            match.createdAt = {};

            if (filters.from) {
                match.createdAt.$gte =
                    filters.from;
            }

            if (filters.to) {
                match.createdAt.$lt =
                    filters.to;
            }
        }

        const result = await this.aggregate(
            [
                {
                    $match: match
                },
                {
                    $group: {
                        _id: null,

                        total: {
                            $sum: 1
                        },

                        delivered: {
                            $sum: {
                                $cond: [
                                    {
                                        $eq: [
                                            '$status',
                                            DELIVERY_STATUS.DELIVERED
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        },

                        failed: {
                            $sum: {
                                $cond: [
                                    {
                                        $ne: [
                                            {
                                                $ifNull: [
                                                    '$failedAt',
                                                    null
                                                ]
                                            },
                                            null
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        },

                        cancelled: {
                            $sum: {
                                $cond: [
                                    {
                                        $eq: [
                                            '$status',
                                            DELIVERY_STATUS.CANCELLED
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        },

                        active: {
                            $sum: {
                                $cond: [
                                    {
                                        $in: [
                                            '$status',
                                            ACTIVE_DELIVERY_STATUSES
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        },
                        pendingReturn: {
                            $sum: {
                                $cond: [
                                    {
                                        $eq: [
                                            '$status',
                                            DELIVERY_STATUS.FAILED
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        },
                        totalCodCollected: {
                            $sum: '$codCollectedAmount'
                        },

                        totalCodReconciled: {
                            $sum: {
                                $cond: [
                                    {
                                        $ne: [
                                            {
                                                $ifNull: [
                                                    '$codReconciledAt',
                                                    null
                                                ]
                                            },
                                            null
                                        ]
                                    },
                                    '$codCollectedAmount',
                                    0
                                ]
                            }
                        }
                    }
                },
                {
                    $project: {
                        _id: 0
                    }
                }
            ],
            options
        );

        const statistics = result[0] || {
            total: 0,
            delivered: 0,
            failed: 0,
            cancelled: 0,
            active: 0,
            totalCodCollected: 0,
            totalCodReconciled: 0
        };

        return {
            ...statistics,

            unresolved:
                statistics.active +
                statistics.pendingReturn,

            totalCodPending:
                statistics.totalCodCollected -
                statistics.totalCodReconciled
        };
    }
}

module.exports = new DeliveryRepository();
