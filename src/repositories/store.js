'use strict';

const BaseRepository = require('./base');

const {
    Store
} = require('../models');

const {
    validateCoordinates,
    toGeoJSONPoint
} = require('../utils/geo');

const {
    escapeRegex
} = require('../utils/sanitize');

const PUBLIC_FIELDS = [
    '_id',
    'name',
    'storeCode',
    'phone',
    'email',
    'address',
    'googlePlaceId',
    'location',
    'openingTime',
    'closingTime',
    'deliveryRadiusKm',
    'isActive'
].join(' ');

class StoreRepository extends BaseRepository {
    constructor() {
        super(Store);
    }

    async findActiveById(
        storeId,
        options = {}
    ) {
        return this.findOne(
            {
                _id: storeId,
                isActive: true
            },
            {
                ...options,

                select: PUBLIC_FIELDS
            }
        );
    }

    async findByStoreCode(
        storeCode,
        options = {}
    ) {
        return this.findOne(
            { storeCode },
            options
        );
    }

    async findByManagerId(
        managerId,
        options = {}
    ) {
        return this.findMany(
            {
                managerId,
                isActive: true
            },
            options
        );
    }

    async findActiveStores(
        options = {}
    ) {
        return this.findMany(
            {
                isActive: true
            },
            {
                ...options,

                limit: options.limit ?? 100,

                select: PUBLIC_FIELDS,

                sort: {
                    name: 1,
                    _id: 1
                }
            }
        );
    }

    async findNearestStores(
        latitude,
        longitude,
        maxDistanceMeters = 30000,
        limit = 10,
        options = {}
    ) {
        validateCoordinates(
            latitude,
            longitude
        );

        if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            throw new RangeError(
                'Invalid store limit'
            );
        }

        if (
            !Number.isFinite(maxDistanceMeters) ||
            maxDistanceMeters <= 0 ||
            maxDistanceMeters > 100000
        ) {
            throw new RangeError(
                'Invalid maximum distance'
            );
        }

        const point = toGeoJSONPoint(
            latitude,
            longitude
        );

        return this.aggregate(
            [
                {
                    $geoNear: {
                        near: point,

                        key: 'location',

                        distanceField:
                            'distanceMeters',

                        maxDistance:
                            maxDistanceMeters,

                        spherical: true,

                        query: {
                            isActive: true
                        }
                    }
                },

                {
                    $match: {
                        $expr: {
                            $lte: [
                                '$distanceMeters',

                                {
                                    $multiply: [
                                        '$deliveryRadiusKm',
                                        1000
                                    ]
                                }
                            ]
                        }
                    }
                },

                {
                    $limit: limit
                },

                {
                    $project: {
                        name: 1,
                        storeCode: 1,
                        phone: 1,
                        address: 1,
                        location: 1,
                        openingTime: 1,
                        closingTime: 1,
                        deliveryRadiusKm: 1,
                        distanceMeters: 1
                    }
                }
            ],
            options
        );
    }

    async findNearestStore(
        latitude,
        longitude,
        maxDistanceMeters = 30000,
        options = {}
    ) {
        const stores =
            await this.findNearestStores(
                latitude,
                longitude,
                maxDistanceMeters,
                1,
                options
            );

        return stores[0] || null;
    }

    async findStores(
        query = {},
        options = {}
    ) {
        const filter = {};

        if (
            typeof query.isActive === 'boolean'
        ) {
            filter.isActive = query.isActive;
        }

        if (query.managerId) {
            filter.managerId = query.managerId;
        }

        if (query.search?.trim()) {
            const keyword = escapeRegex(
                query.search.trim().slice(0, 100)
            );

            filter.$or = [
                {
                    name: {
                        $regex: keyword,
                        $options: 'i'
                    }
                },
                {
                    storeCode: {
                        $regex: `^${keyword}`,
                        $options: 'i'
                    }
                }
            ];
        }

        return this.paginate(
            filter,
            {
                ...options,

                page: query.page ?? 1,

                limit: query.limit ?? 20,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    async updateStore(
        storeId,
        data,
        options = {}
    ) {
        return this.updateById(
            storeId,
            {
                $set: data
            },
            options
        );
    }

    async updateLocation(
        storeId,
        latitude,
        longitude,
        options = {}
    ) {
        validateCoordinates(
            latitude,
            longitude
        );

        return this.updateById(
            storeId,
            {
                $set: {
                    location: toGeoJSONPoint(
                        latitude,
                        longitude
                    )
                }
            },
            options
        );
    }

    async updateStatus(
        storeId,
        isActive,
        options = {}
    ) {
        if (typeof isActive !== 'boolean') {
            throw new TypeError(
                'Invalid store status'
            );
        }

        return this.updateById(
            storeId,
            {
                $set: {
                    isActive
                }
            },
            options
        );
    }
}

module.exports = new StoreRepository();