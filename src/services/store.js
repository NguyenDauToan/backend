
'use strict';

const mongoose = require('mongoose');

const {
    Store,
    User,
    Inventory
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
    toGeoJSONPoint,
    fromGeoJSONPoint,
    isValidCoordinates
} = require('../utils/geo');

const {
    generateStoreCode
} = require('../utils/orderCode');

const {
    escapeRegex
} = require('../utils/sanitize');

class StoreService {

    // ==========================
    // HELPERS
    // ==========================

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền quản lý cửa hàng'
            );
        }
    }

    serialize(store) {
        return {
            id: String(store._id),

            storeCode: store.storeCode,

            name: store.name,

            phone: store.phone,

            email: store.email,

            address: store.address,

            googlePlaceId: store.googlePlaceId,

            coordinates: fromGeoJSONPoint(
                store.location
            ),

            openingTime: store.openingTime,

            closingTime: store.closingTime,

            deliveryRadiusKm:
                store.deliveryRadiusKm,

            isActive: store.isActive,

            ...(store.distanceMeters !== undefined
                ? {
                    distanceMeters: Math.round(
                        store.distanceMeters
                    ),

                    distanceKm: Number(
                        (store.distanceMeters / 1000)
                            .toFixed(2)
                    )
                }
                : {})
        };
    }

    buildLocation(coordinates) {
        if (
            !coordinates ||
            !isValidCoordinates(
                coordinates.latitude,
                coordinates.longitude
            )
        ) {
            throw new BadRequestError(
                'Tọa độ cửa hàng không hợp lệ',
                ERROR_CODES.INVALID_COORDINATES
            );
        }

        return toGeoJSONPoint(
            coordinates.latitude,
            coordinates.longitude
        );
    }

    async validateManager(managerId) {
        if (!managerId) {
            return;
        }

        const manager = await User.exists({
            _id: managerId,

            role: ROLES.MANAGER,

            status: USER_STATUS.ACTIVE,

            deletedAt: null
        });

        if (!manager) {
            throw new BadRequestError(
                'Tài khoản quản lý không hợp lệ'
            );
        }
    }

    // ==========================
    // GET ACTIVE STORES
    // ==========================

    async getStores(query = {}) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 20;

        const skip = (page - 1) * limit;

        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100 ||
            skip > 10000
        ) {
            throw new BadRequestError(
                'Phân trang không hợp lệ'
            );
        }

        const filter = {
            isActive: true
        };

        if (query.search) {
            const search = escapeRegex(
                String(query.search).trim().slice(0, 100)
            );

            filter.$or = [
                {
                    name: {
                        $regex: search,
                        $options: 'i'
                    }
                },
                {
                    address: {
                        $regex: search,
                        $options: 'i'
                    }
                }
            ];
        }

        const [stores, total] = await Promise.all([
            Store.find(filter)
                .sort({ name: 1, _id: 1 })
                .skip(skip)
                .limit(limit)
                .lean()
                .exec(),

            Store.countDocuments(filter)
        ]);

        return {
            items: stores.map(
                store => this.serialize(store)
            ),

            pagination: {
                page,
                limit,
                total,

                totalPages: Math.ceil(
                    total / limit
                )
            }
        };
    }

    // ==========================
    // GET STORE BY ID
    // ==========================

    async getStoreById(storeId, options = {}) {
        const filter = {
            _id: storeId
        };

        if (!options.includeInactive) {
            filter.isActive = true;
        }

        const store = await Store.findOne(filter)
            .session(options.session || null)
            .lean()
            .exec();

        if (!store) {
            throw new NotFoundError(
                'Không tìm thấy cửa hàng',
                ERROR_CODES.STORE_NOT_FOUND
            );
        }

        return this.serialize(store);
    }

    // ==========================
    // CREATE STORE
    // ==========================

    async createStore(data, actor) {
        this.assertManager(actor);

        await this.validateManager(data.managerId);

        const location = this.buildLocation(
            data.coordinates
        );

        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                const store = new Store({
                    storeCode: generateStoreCode(),

                    name: data.name,

                    phone: data.phone,

                    email: data.email,

                    address: data.address,

                    googlePlaceId:
                        data.googlePlaceId,

                    location,

                    managerId:
                        data.managerId || actor.id,

                    openingTime: data.openingTime,

                    closingTime: data.closingTime,

                    deliveryRadiusKm:
                        data.deliveryRadiusKm ?? 10,

                    isActive: data.isActive ?? true
                });

                await store.save();

                return this.serialize(store);

            } catch (error) {
                if (error.code !== 11000) {
                    throw error;
                }

                if (attempt === 3) {
                    throw new ConflictError(
                        'Không thể tạo mã cửa hàng'
                    );
                }
            }
        }
    }

    // ==========================
    // UPDATE STORE
    // ==========================

    async updateStore(storeId, data, actor) {
        this.assertManager(actor);

        await this.validateManager(data.managerId);

        const update = {};

        const fields = [
            'name',
            'phone',
            'email',
            'address',
            'googlePlaceId',
            'managerId',
            'openingTime',
            'closingTime',
            'deliveryRadiusKm',
            'isActive'
        ];

        for (const field of fields) {
            if (data[field] !== undefined) {
                update[field] = data[field];
            }
        }

        if (data.coordinates !== undefined) {
            update.location = this.buildLocation(
                data.coordinates
            );
        }

        const store = await Store.findByIdAndUpdate(
            storeId,
            {
                $set: update
            },
            {
                new: true,
                runValidators: true
            }
        )
            .lean()
            .exec();

        if (!store) {
            throw new NotFoundError(
                'Không tìm thấy cửa hàng',
                ERROR_CODES.STORE_NOT_FOUND
            );
        }

        return this.serialize(store);
    }

    // ==========================
    // DISABLE STORE
    // ==========================

    async deleteStore(storeId, actor) {
        this.assertManager(actor);

        return this.updateStore(
            storeId,
            { isActive: false },
            actor
        );
    }

    // ==========================
    // FIND NEAREST STORES
    // ==========================

    async findNearestStores(
        latitude,
        longitude,
        radiusKm = 10,
        limit = 10
    ) {
        const location = this.buildLocation({
            latitude,
            longitude
        });

        if (
            !Number.isFinite(radiusKm) ||
            radiusKm <= 0 ||
            radiusKm > 30 ||
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            throw new BadRequestError(
                'Phạm vi tìm kiếm không hợp lệ'
            );
        }

        const stores = await Store.aggregate([
            {
                $geoNear: {
                    near: location,

                    key: 'location',

                    distanceField: 'distanceMeters',

                    maxDistance: radiusKm * 1000,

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
            }
        ]);

        return stores.map(
            store => this.serialize(store)
        );
    }

    // ==========================
    // CHECK STORE INVENTORY
    // ==========================

    async checkStoreAvailability(
        storeId,
        items,
        options = {}
    ) {
        if (
            !Array.isArray(items) ||
            !items.length ||
            items.length > 100
        ) {
            throw new BadRequestError(
                'Danh sách sản phẩm không hợp lệ'
            );
        }

        const requirements = new Map();

        for (const item of items) {
            if (
                !mongoose.isObjectIdOrHexString(
                    item.variantId
                ) ||
                !Number.isSafeInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 999
            ) {
                throw new BadRequestError(
                    'Thông tin sản phẩm không hợp lệ'
                );
            }

            const key = String(item.variantId);

            requirements.set(
                key,
                (requirements.get(key) || 0) +
                item.quantity
            );
        }

        const inventories = await Inventory.find({
            storeId,

            variantId: {
                $in: [...requirements.keys()]
            }
        })
            .select(
                'variantId quantity reservedQuantity'
            )
            .session(options.session || null)
            .lean()
            .exec();

        const inventoryMap = new Map(
            inventories.map(inventory => [
                String(inventory.variantId),

                inventory.quantity -
                    inventory.reservedQuantity
            ])
        );

        const unavailableItems = [];

        for (const [variantId, quantity]
            of requirements) {

            const availableQuantity =
                inventoryMap.get(variantId) || 0;

            if (availableQuantity < quantity) {
                unavailableItems.push({
                    variantId,

                    requestedQuantity: quantity,

                    availableQuantity
                });
            }
        }

        return {
            storeId: String(storeId),

            available: unavailableItems.length === 0,

            unavailableItems
        };
    }

    // ==========================
    // FIND FULFILLMENT STORE
    // ==========================

    async findFulfillmentStore(
        coordinates,
        items
    ) {
        const stores = await this.findNearestStores(
            coordinates.latitude,

            coordinates.longitude,

            30,

            20
        );

        if (!stores.length) {
            throw new NotFoundError(
                'Không có cửa hàng trong phạm vi giao hàng',
                ERROR_CODES.DELIVERY_OUT_OF_RANGE
            );
        }

        const variantIds = [
            ...new Set(
                items.map(item =>
                    String(item.variantId)
                )
            )
        ];

        const inventories = await Inventory.find({
            storeId: {
                $in: stores.map(store => store.id)
            },

            variantId: {
                $in: variantIds
            }
        })
            .select(
                'storeId variantId quantity reservedQuantity'
            )
            .lean()
            .exec();

        const stockMap = new Map();

        for (const inventory of inventories) {
            const key =
                `${inventory.storeId}:${inventory.variantId}`;

            stockMap.set(
                key,

                inventory.quantity -
                    inventory.reservedQuantity
            );
        }

        const requirements = new Map();

        for (const item of items) {
            if (
                !Number.isSafeInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 999
            ) {
                throw new BadRequestError(
                    'Số lượng sản phẩm không hợp lệ'
                );
            }

            const key = String(item.variantId);

            requirements.set(
                key,

                (requirements.get(key) || 0) +
                    item.quantity
            );
        }

        if (!requirements.size) {
            throw new BadRequestError(
                'Danh sách sản phẩm đang trống'
            );
        }

        for (const store of stores) {
            const available = [
                ...requirements.entries()
            ].every(([variantId, quantity]) => {
                const key =
                    `${store.id}:${variantId}`;

                return (
                    (stockMap.get(key) || 0) >= quantity
                );
            });

            if (available) {
                return store;
            }
        }

        throw new ConflictError(
            'Không có cửa hàng đủ tồn kho cho đơn hàng',
            ERROR_CODES.INSUFFICIENT_STOCK
        );
    }
}

module.exports = new StoreService();
