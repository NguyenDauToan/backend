'use strict';

const BaseRepository = require('./base');

const {
    Inventory,
    InventoryTransaction
} = require('../models');

class InventoryRepository extends BaseRepository {
    constructor() {
        super(Inventory);
    }

    assertQuantity(quantity) {
        if (
            !Number.isSafeInteger(quantity) ||
            quantity <= 0
        ) {
            throw new RangeError(
                'Quantity must be a positive integer'
            );
        }
    }

    async findByVariantAndStore(
        variantId,
        storeId,
        options = {}
    ) {
        return this.findOne(
            {
                variantId,
                storeId
            },
            options
        );
    }

    async findByProduct(
        productId,
        storeId,
        options = {}
    ) {
        const filter = { productId };

        if (storeId) {
            filter.storeId = storeId;
        }

        return this.findMany(
            filter,
            {
                ...options,
                limit: options.limit ?? 100
            }
        );
    }

    async initializeInventory(
        data,
        options = {}
    ) {
        return Inventory.findOneAndUpdate(
            {
                variantId: data.variantId,

                storeId: data.storeId
            },
            {
                $setOnInsert: {
                    productId: data.productId,

                    variantId: data.variantId,

                    storeId: data.storeId,

                    quantity: 0,

                    reservedQuantity: 0,

                    lowStockThreshold:
                        data.lowStockThreshold ?? 5
                }
            },
            {
                upsert: true,

                new: true,

                runValidators: true,

                setDefaultsOnInsert: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async findInventory(
        query = {},
        options = {}
    ) {
        const {
            page = 1,
            limit = 20,
            storeId,
            productId,
            variantId,
            lowStock
        } = query;

        const filter = {};

        if (storeId) {
            filter.storeId = storeId;
        }

        if (productId) {
            filter.productId = productId;
        }

        if (variantId) {
            filter.variantId = variantId;
        }

        const availableExpression = {
            $subtract: [
                '$quantity',
                '$reservedQuantity'
            ]
        };

        if (lowStock === true) {
            filter.$expr = {
                $lte: [
                    availableExpression,
                    '$lowStockThreshold'
                ]
            };
        }

        if (lowStock === false) {
            filter.$expr = {
                $gt: [
                    availableExpression,
                    '$lowStockThreshold'
                ]
            };
        }

        return this.paginate(
            filter,
            {
                ...options,

                page,

                limit,

                sort: {
                    updatedAt: -1,
                    _id: -1
                }
            }
        );
    }

    async importStock(
        variantId,
        storeId,
        quantity,
        options = {}
    ) {
        this.assertQuantity(quantity);

        return Inventory.findOneAndUpdate(
            {
                variantId,
                storeId,

                quantity: {
                    $lte:
                        Number.MAX_SAFE_INTEGER -
                        quantity
                }
            },
            {
                $inc: {
                    quantity
                },

                $set: {
                    lastRestockedAt: new Date()
                }
            },
            {
                new: false,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async exportStock(
        variantId,
        storeId,
        quantity,
        options = {}
    ) {
        this.assertQuantity(quantity);

        return Inventory.findOneAndUpdate(
            {
                variantId,

                storeId,

                $expr: {
                    $gte: [
                        {
                            $subtract: [
                                '$quantity',

                                '$reservedQuantity'
                            ]
                        },

                        quantity
                    ]
                }
            },
            {
                $inc: {
                    quantity: -quantity
                }
            },
            {
                new: false,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async reserveStock(
        variantId,
        storeId,
        quantity,
        options = {}
    ) {
        this.assertQuantity(quantity);

        return Inventory.findOneAndUpdate(
            {
                variantId,

                storeId,

                $expr: {
                    $gte: [
                        {
                            $subtract: [
                                '$quantity',

                                '$reservedQuantity'
                            ]
                        },

                        quantity
                    ]
                }
            },
            {
                $inc: {
                    reservedQuantity: quantity
                }
            },
            {
                new: false,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async releaseStock(
        variantId,
        storeId,
        quantity,
        options = {}
    ) {
        this.assertQuantity(quantity);

        return Inventory.findOneAndUpdate(
            {
                variantId,

                storeId,

                reservedQuantity: {
                    $gte: quantity
                }
            },
            {
                $inc: {
                    reservedQuantity: -quantity
                }
            },
            {
                new: false,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async confirmSale(
        variantId,
        storeId,
        quantity,
        options = {}
    ) {
        this.assertQuantity(quantity);

        return Inventory.findOneAndUpdate(
            {
                variantId,

                storeId,

                quantity: {
                    $gte: quantity
                },

                reservedQuantity: {
                    $gte: quantity
                }
            },
            {
                $inc: {
                    quantity: -quantity,

                    reservedQuantity: -quantity
                }
            },
            {
                new: false,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async returnStock(
        variantId,
        storeId,
        quantity,
        options = {}
    ) {
        this.assertQuantity(quantity);

        return Inventory.findOneAndUpdate(
            {
                variantId,
                storeId,

                quantity: {
                    $lte:
                        Number.MAX_SAFE_INTEGER -
                        quantity
                }
            },
            {
                $inc: {
                    quantity
                }
            },
            {
                new: false,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async adjustStock(
        variantId,
        storeId,
        newQuantity,
        options = {}
    ) {
        if (
            !Number.isSafeInteger(newQuantity) ||
            newQuantity < 0
        ) {
            throw new RangeError(
                'Invalid inventory quantity'
            );
        }

        return Inventory.findOneAndUpdate(
            {
                variantId,

                storeId,

                reservedQuantity: {
                    $lte: newQuantity
                }
            },
            {
                $set: {
                    quantity: newQuantity
                }
            },
            {
                new: false,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async updateLowStockThreshold(
        inventoryId,
        threshold,
        options = {}
    ) {
        if (
            !Number.isSafeInteger(threshold) ||
            threshold < 0
        ) {
            throw new RangeError(
                'Invalid low stock threshold'
            );
        }

        return this.updateById(
            inventoryId,
            {
                $set: {
                    lowStockThreshold: threshold
                }
            },
            options
        );
    }

    async findLowStock(
        storeId,
        options = {}
    ) {
        const filter = {
            $expr: {
                $lte: [
                    {
                        $subtract: [
                            '$quantity',

                            '$reservedQuantity'
                        ]
                    },

                    '$lowStockThreshold'
                ]
            }
        };

        if (storeId) {
            filter.storeId = storeId;
        }

        return this.findMany(
            filter,
            {
                ...options,

                limit: options.limit ?? 100,

                sort: {
                    updatedAt: -1,
                    _id: -1
                }
            }
        );
    }

    async createTransaction(
        data,
        options = {}
    ) {
        const transaction =
            new InventoryTransaction(data);

        return transaction.save({
            session: options.session
        });
    }

    async findTransactionByOperationId(
        operationId,
        options = {}
    ) {
        return InventoryTransaction.findOne({
            operationId
        })
            .session(options.session || null)
            .lean()
            .exec();
    }

    async findTransactions(
        inventoryId,
        options = {}
    ) {
        const repository =
            new BaseRepository(
                InventoryTransaction
            );

        return repository.paginate(
            {
                inventoryId
            },
            {
                ...options,

                sort: {
                    createdAt: -1,

                    _id: -1
                }
            }
        );
    }
}

module.exports = new InventoryRepository();