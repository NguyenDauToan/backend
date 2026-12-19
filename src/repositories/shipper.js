
'use strict';

const BaseRepository = require('./base');

const {
    ShipperProfile
} = require('../models');

const {
    isValidObjectId
} = require('../utils/objectId');

const {
    SHIPPER_VEHICLE_TYPES,
    SHIPPER_POLICY
} = require('../constants');

class ShipperRepository extends BaseRepository {

    buildActiveCountExpression() {

        return {
            $cond: [
                {
                    $isArray: '$activeDeliveryIds'
                },
                {
                    $size: '$activeDeliveryIds'
                },
                null
            ]
        };
    }

    buildCapacityFilter() {

        return {
            $and: [
                {
                    $isArray: '$activeDeliveryIds'
                },
                {
                    $in: [
                        {
                            $type: '$maxActiveDeliveries'
                        },
                        ['int', 'long', 'double', 'decimal']
                    ]
                },
                {
                    $gte: [
                        '$maxActiveDeliveries',
                        SHIPPER_POLICY.MIN_ACTIVE_DELIVERIES
                    ]
                },
                {
                    $lte: [
                        '$maxActiveDeliveries',
                        SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES
                    ]
                },
                {
                    $lt: [
                        this.buildActiveCountExpression(),
                        '$maxActiveDeliveries'
                    ]
                }
            ]
        };
    }

    constructor() {
        super(ShipperProfile);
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
    // FIND SHIPPER
    // ==========================================

    async findByUserId(userId, options = {}) {
        this.assertId(userId, 'userId');

        return this.findOne(
            { userId },
            options
        );
    }

    async findByEmployeeCode(
        employeeCode,
        options = {}
    ) {
        if (
            typeof employeeCode !== 'string' ||
            !employeeCode.trim()
        ) {
            throw new TypeError(
                'Invalid employeeCode'
            );
        }

        return this.findOne(
            {
                employeeCode: employeeCode
                    .trim()
                    .toUpperCase()
            },
            options
        );
    }

    async findByStoreId(storeId, options = {}) {
        this.assertId(storeId, 'storeId');

        return this.paginate(
            { storeId },
            options
        );
    }

    async findByActiveDeliveryId(
        deliveryId,
        options = {}
    ) {
        this.assertId(deliveryId, 'deliveryId');

        return this.findOne(
            {
                activeDeliveryIds: deliveryId
            },
            options
        );
    }

    // ==========================================
    // AVAILABLE SHIPPERS
    // ==========================================

    async findAvailableShippers(
        storeId,
        options = {}
    ) {
        this.assertId(storeId, 'storeId');

        return this.findMany(
            {
                storeId,

                isOnline: true,

                isAvailable: true,

                $expr: this.buildCapacityFilter()
            },
            {
                sort: {
                    lastActiveAt: -1,
                    _id: -1
                },

                ...options
            }
        );
    }

    async countAvailableShippers(
        storeId,
        options = {}
    ) {
        this.assertId(storeId, 'storeId');

        return this.count(
            {
                storeId,

                isOnline: true,

                isAvailable: true,

                $expr: this.buildCapacityFilter()
            },
            options
        );
    }

    // ==========================================
    // UPDATE PROFILE
    // ==========================================

    async updateProfile(
        userId,
        data,
        options = {}
    ) {
        this.assertId(userId, 'userId');

        const update = {};

        const allowedFields = [
            'vehicleType',
            'licensePlate',
            'note'
        ];

        for (const field of allowedFields) {
            if (Object.hasOwn(data, field)) {
                update[field] = data[field];
            }
        }

        if (
            Object.hasOwn(update, 'vehicleType') &&
            !Object.values(
                SHIPPER_VEHICLE_TYPES
            ).includes(update.vehicleType)
        ) {
            throw new TypeError(
                'Invalid vehicleType'
            );
        }

        if (Object.keys(update).length === 0) {
            throw new Error(
                'No profile fields to update'
            );
        }

        return this.updateOne(
            { userId },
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
    // ONLINE / OFFLINE
    // ==========================================

    async setOnline(userId, options = {}) {
        this.assertId(userId, 'userId');

        const now = new Date();

        return this.updateOne(
            {
                userId,
                isOnline: false
            },
            {
                $set: {
                    isOnline: true,
                    isAvailable: false,
                    lastOnlineAt: now,
                    lastActiveAt: now
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    async setOffline(userId, options = {}) {
        this.assertId(userId, 'userId');

        return this.updateOne(
            {
                userId,
                isOnline: true
            },
            {
                $set: {
                    isOnline: false,
                    isAvailable: false,
                    lastOfflineAt: new Date()
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // HEARTBEAT
    // ==========================================

    async updateHeartbeat(
        userId,
        options = {}
    ) {
        this.assertId(userId, 'userId');

        return this.updateOne(
            {
                userId,
                isOnline: true
            },
            {
                $max: {
                    lastActiveAt: new Date()
                },
                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // AVAILABILITY
    // ==========================================

    async updateAvailability(
        userId,
        isAvailable,
        options = {}
    ) {
        this.assertId(userId, 'userId');

        if (typeof isAvailable !== 'boolean') {
            throw new TypeError(
                'isAvailable must be a boolean'
            );
        }

        const filter = {
            userId
        };

        if (isAvailable) {
            filter.isOnline = true;
        }

        return this.updateOne(
            filter,
            {
                $set: {
                    isAvailable
                },

                $inc: {
                    __v: 1
                }
            },
            options
        );
    }
    // ==========================================
    // CLAIM ACTIVE DELIVERY
    // ==========================================




    async claimActiveDelivery(
        userId,
        storeId,
        deliveryId,
        options = {}
    ) {

        this.assertId(userId, 'userId');
        this.assertId(storeId, 'storeId');
        this.assertId(deliveryId, 'deliveryId');

        this.assertTransaction(options);

        return this.updateOne(
            {
                userId,

                storeId,

                isOnline: true,

                isAvailable: true,

                activeDeliveryIds: {
                    $ne: deliveryId
                },

                $expr: this.buildCapacityFilter()
            },
            {
                $addToSet: {
                    activeDeliveryIds: deliveryId
                },

                $inc: {
                    __v: 1
                }
            },
            options
        );
    }


    // ==========================================
    // CLEAR ACTIVE DELIVERY
    // ==========================================



    async clearActiveDelivery(
        userId,
        deliveryId,
        options = {}
    ) {

        this.assertId(userId, 'userId');
        this.assertId(deliveryId, 'deliveryId');

        this.assertTransaction(options);

        return this.updateOne(
            {
                userId,

                activeDeliveryIds: deliveryId
            },
            {
                $pull: {
                    activeDeliveryIds: deliveryId
                },

                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    // ==========================================
    // CHANGE STORE
    // ==========================================

    async changeStore(
        userId,
        storeId,
        options = {}
    ) {
        this.assertId(userId, 'userId');
        this.assertId(storeId, 'storeId');

        this.assertTransaction(options);

        return this.updateOne(
            {
                userId,

                activeDeliveryIds: {
                    $size: 0
                }
            },
            {
                $set: {
                    storeId,

                    isOnline: false,

                    isAvailable: false,

                    lastOfflineAt: new Date()
                },

                $inc: {
                    __v: 1
                }
            },
            options
        );
    }
    // ==========================================
    // STORE STATISTICS
    // ==========================================


    async getStoreStatistics(
        storeId,
        options = {}
    ) {
        this.assertId(storeId, 'storeId');

        const {
            toObjectId
        } = require('../utils/objectId');

        const result = await this.aggregate(
            [
                {
                    $match: {
                        storeId: toObjectId(storeId)
                    }
                },
                {
                    $match: {
                        activeDeliveryIds: {
                            $type: 'array'
                        },

                        maxActiveDeliveries: {
                            $type: 'number',

                            $gte:
                                SHIPPER_POLICY.MIN_ACTIVE_DELIVERIES,

                            $lte:
                                SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES
                        }
                    }
                },
                {
                    $addFields: {
                        activeCount: this.buildActiveCountExpression()
                    }
                },

                {
                    $group: {
                        _id: null,

                        total: {
                            $sum: 1
                        },

                        online: {
                            $sum: {
                                $cond: [
                                    '$isOnline',
                                    1,
                                    0
                                ]
                            }
                        },

                        offline: {
                            $sum: {
                                $cond: [
                                    '$isOnline',
                                    0,
                                    1
                                ]
                            }
                        },

                        available: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            '$isOnline',

                                            '$isAvailable',

                                            {
                                                $lt: [
                                                    '$activeCount',
                                                    '$maxActiveDeliveries'
                                                ]
                                            }
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        },

                        delivering: {
                            $sum: {
                                $cond: [
                                    {
                                        $gt: [
                                            '$activeCount',
                                            0
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        },

                        fullCapacity: {
                            $sum: {
                                $cond: [
                                    {
                                        $gte: [
                                            '$activeCount',
                                            '$maxActiveDeliveries'
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        },

                        activeDeliveries: {
                            $sum: '$activeCount'
                        },

                        totalCapacity: {
                            $sum: '$maxActiveDeliveries'
                        },

                        availableCapacity: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            '$isOnline',
                                            '$isAvailable'
                                        ]
                                    },
                                    {
                                        $max: [
                                            0,
                                            {
                                                $subtract: [
                                                    '$maxActiveDeliveries',
                                                    '$activeCount'
                                                ]
                                            }
                                        ]
                                    },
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

        return result[0] || {
            total: 0,
            online: 0,
            offline: 0,
            available: 0,
            delivering: 0,
            fullCapacity: 0,
            activeDeliveries: 0,
            totalCapacity: 0,
            availableCapacity: 0
        };
    }



    async updateCapacity(
        userId,
        maxActiveDeliveries,
        options = {}
    ) {

        this.assertId(userId, 'userId');

        this.assertTransaction(options);

        if (
            !Number.isSafeInteger(maxActiveDeliveries) ||

            maxActiveDeliveries <
            SHIPPER_POLICY.MIN_ACTIVE_DELIVERIES ||

            maxActiveDeliveries >
            SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES
        ) {

            throw new TypeError(
                'Invalid maximum active deliveries'
            );
        }

        return this.updateOne(
            {
                userId,

                $expr: {
                    $and: [
                        {
                            $isArray: '$activeDeliveryIds'
                        },
                        {
                            $lte: [
                                this.buildActiveCountExpression(),
                                maxActiveDeliveries
                            ]
                        }
                    ]
                }
            },
            {
                $set: {
                    maxActiveDeliveries
                },

                $inc: {
                    __v: 1
                }
            },
            options
        );
    }

    async getCapacity(
        userId,
        options = {}
    ) {

        this.assertId(userId, 'userId');

        const profile = await this.findByUserId(
            userId,
            {
                ...options,

                select: [
                    '_id',
                    'userId',
                    'storeId',
                    'isOnline',
                    'isAvailable',
                    'activeDeliveryIds',
                    'maxActiveDeliveries'
                ].join(' '),

                lean: true
            }
        );

        if (!profile) {
            return null;
        }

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
            profile.activeDeliveryIds.map(
                id => String(id)
            );

        const activeDeliveryCount =
            activeDeliveryIds.length;

        if (
            new Set(activeDeliveryIds).size !==
            activeDeliveryCount ||

            activeDeliveryCount >
            profile.maxActiveDeliveries
        ) {

            throw new Error(
                'Invalid active delivery list'
            );
        }

        const remainingCapacity = Math.max(
            0,

            profile.maxActiveDeliveries -
            activeDeliveryCount
        );

        return {

            userId: String(profile.userId),

            storeId: String(profile.storeId),

            isOnline: profile.isOnline,

            isAvailable: profile.isAvailable,

            activeDeliveryIds,

            activeDeliveryCount,

            maxActiveDeliveries:
                profile.maxActiveDeliveries,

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


}

module.exports = new ShipperRepository();
