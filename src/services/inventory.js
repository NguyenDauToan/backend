'use strict';

const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const {
    Inventory,
    InventoryTransaction,
    Product,
    ProductVariant,
    Store
} = require('../models');

const {
    ROLES,
    ERROR_CODES,
    INVENTORY_TYPES
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ConflictError,
    ForbiddenError
} = require('../errors');

class InventoryService {

    // ==========================
    // HELPERS
    // ==========================

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền quản lý tồn kho'
            );
        }
    }

    assertQuantity(quantity, allowZero = false) {
        if (
            !Number.isSafeInteger(quantity) ||
            quantity < (allowZero ? 0 : 1) ||
            quantity > 1000000
        ) {
            throw new BadRequestError(
                'Số lượng hàng không hợp lệ',
                ERROR_CODES.INVALID_STOCK_QUANTITY
            );
        }
    }

    serialize(inventory) {
        return {
            id: String(inventory._id),

            productId: inventory.productId,

            variantId: inventory.variantId,

            storeId: inventory.storeId,

            quantity: inventory.quantity,

            reservedQuantity:
                inventory.reservedQuantity,

            availableQuantity:
                inventory.quantity -
                inventory.reservedQuantity,

            lowStockThreshold:
                inventory.lowStockThreshold,

            lastRestockedAt:
                inventory.lastRestockedAt,

            updatedAt: inventory.updatedAt
        };
    }

    async withTransaction(session, operation) {
        if (session) {
            if (!session.inTransaction()) {
                throw new Error(
                    'Active MongoDB transaction is required'
                );
            }

            return operation(session);
        }

        return mongoose.connection.transaction(
            operation
        );
    }

    // ==========================
    // VALIDATE STORE AND VARIANT
    // ==========================

    async validateReferences(
        storeId,
        variantId,
        session
    ) {
        const store = await Store.findOne({
            _id: storeId,
            isActive: true
        })
            .session(session)
            .lean()
            .exec();

        if (!store) {
            throw new NotFoundError(
                'Cửa hàng không tồn tại hoặc đã ngừng hoạt động',
                ERROR_CODES.STORE_NOT_FOUND
            );
        }

        const variant =
            await ProductVariant.findOne({
                _id: variantId
            })
                .session(session)
                .lean()
                .exec();

        if (!variant) {
            throw new NotFoundError(
                'Không tìm thấy biến thể sản phẩm',
                ERROR_CODES.PRODUCT_VARIANT_NOT_FOUND
            );
        }

        const product = await Product.findOne({
            _id: variant.productId,
            deletedAt: null
        })
            .session(session)
            .lean()
            .exec();

        if (!product) {
            throw new NotFoundError(
                'Không tìm thấy sản phẩm',
                ERROR_CODES.PRODUCT_NOT_FOUND
            );
        }

        return { store, variant, product };
    }

    // ==========================
    // GET INVENTORY
    // ==========================

    async getInventory(
        storeId,
        variantId,
        options = {}
    ) {
        const inventory = await Inventory.findOne({
            storeId,
            variantId
        })
            .session(options.session || null)
            .lean()
            .exec();

        if (!inventory) {
            throw new NotFoundError(
                'Không tìm thấy tồn kho',
                ERROR_CODES.INVENTORY_NOT_FOUND
            );
        }

        return this.serialize(inventory);
    }

    // ==========================
    // CHECK AVAILABLE STOCK
    // ==========================

    async checkAvailability(
        storeId,
        variantId,
        quantity,
        options = {}
    ) {
        this.assertQuantity(quantity);

        const inventory = await Inventory.findOne({
            storeId,
            variantId
        })
            .select('quantity reservedQuantity')
            .session(options.session || null)
            .lean()
            .exec();

        const available = inventory
            ? inventory.quantity -
            inventory.reservedQuantity
            : 0;

        return {
            available: available >= quantity,

            availableQuantity: available,

            requestedQuantity: quantity
        };
    }

    // ==========================
    // INVENTORY LIST
    // ==========================

    async getInventories(query = {}, actor) {
        this.assertManager(actor);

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

        const filter = {};

        for (const field of [
            'storeId',
            'productId',
            'variantId'
        ]) {
            if (query[field]) {
                filter[field] = query[field];
            }
        }

        if (query.lowStock !== undefined) {
            filter.$expr = {
                [query.lowStock ? '$lte' : '$gt']: [
                    {
                        $subtract: [
                            '$quantity',
                            '$reservedQuantity'
                        ]
                    },
                    '$lowStockThreshold'
                ]
            };
        }

        const [items, total] = await Promise.all([
            Inventory.find(filter)
                .sort({ updatedAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
                .exec(),

            Inventory.countDocuments(filter)
        ]);

        return {
            items: items.map(
                item => this.serialize(item)
            ),

            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    }

    // ==========================
    // CALCULATE STOCK MOVEMENT
    // ==========================

    calculateMovement(type, quantity, inventory) {
        let nextQuantity = inventory.quantity;

        let nextReserved =
            inventory.reservedQuantity;

        switch (type) {
            case INVENTORY_TYPES.IMPORT:
            case INVENTORY_TYPES.RETURN:
                nextQuantity += quantity;
                break;

            case INVENTORY_TYPES.EXPORT:
                nextQuantity -= quantity;
                break;

            case INVENTORY_TYPES.RESERVE:
                nextReserved += quantity;
                break;

            case INVENTORY_TYPES.RELEASE:
                nextReserved -= quantity;
                break;

            case INVENTORY_TYPES.SALE:
                nextQuantity -= quantity;
                nextReserved -= quantity;
                break;

            case INVENTORY_TYPES.ADJUSTMENT:
                nextQuantity = quantity;
                break;

            default:
                throw new BadRequestError(
                    'Loại giao dịch tồn kho không hợp lệ'
                );
        }

        if (
            !Number.isSafeInteger(nextQuantity) ||
            !Number.isSafeInteger(nextReserved) ||
            nextQuantity < 0 ||
            nextReserved < 0 ||
            nextReserved > nextQuantity
        ) {
            throw new ConflictError(
                'Số lượng tồn kho không đủ hoặc không hợp lệ',
                ERROR_CODES.INSUFFICIENT_STOCK
            );
        }

        return {
            quantity: nextQuantity,

            reservedQuantity: nextReserved
        };
    }

    // ==========================
    // EXECUTE STOCK MOVEMENT
    // ==========================

    async executeMovement(data, options = {}) {
        const {
            storeId,
            variantId,
            type,
            quantity,
            orderId,
            performedBy,
            note
        } = data;

        this.assertQuantity(
            quantity,
            type === INVENTORY_TYPES.ADJUSTMENT
        );

        const operationId = data.operationId;

        if (
            typeof operationId !== 'string' ||
            !operationId.trim() ||
            operationId.length > 200
        ) {
            throw new BadRequestError(
                'Operation ID không hợp lệ'
            );
        }

        return this.withTransaction(
            options.session,

            async session => {
                const existing =
                    await InventoryTransaction.findOne({
                        operationId
                    })
                        .session(session)
                        .lean()
                        .exec();

                if (existing) {
                    const sameOperation =
                        String(existing.storeId) ===
                        String(storeId) &&

                        String(existing.variantId) ===
                        String(variantId) &&

                        existing.type === type &&

                        String(existing.orderId || '') ===
                        String(orderId || '') &&

                        (
                            type === INVENTORY_TYPES.ADJUSTMENT
                                ? existing.afterQuantity === quantity
                                : existing.quantity === quantity
                        );

                    if (!sameOperation) {
                        throw new ConflictError(
                            'Operation ID đã được sử dụng cho giao dịch khác',
                            ERROR_CODES.IDEMPOTENCY_CONFLICT
                        );
                    }

                    return {
                        duplicated: true,

                        transactionId:
                            String(existing._id),

                        quantity:
                            existing.afterQuantity,

                        reservedQuantity:
                            existing.afterReservedQuantity,

                        availableQuantity:
                            existing.afterQuantity -
                            existing.afterReservedQuantity
                    };
                }

                let inventory =
                    await Inventory.findOne({
                        storeId,
                        variantId
                    })
                        .session(session)
                        .lean()
                        .exec();

                if (
                    !inventory &&
                    type === INVENTORY_TYPES.IMPORT
                ) {
                    const { variant } =
                        await this.validateReferences(
                            storeId,
                            variantId,
                            session
                        );

                    const document = new Inventory({
                        productId: variant.productId,
                        variantId,
                        storeId,
                        quantity: 0,
                        reservedQuantity: 0
                    });

                    await document.save({ session });

                    inventory = document.toObject();
                }

                if (!inventory) {
                    throw new NotFoundError(
                        'Không tìm thấy tồn kho',
                        ERROR_CODES.INVENTORY_NOT_FOUND
                    );
                }

                const next =
                    this.calculateMovement(
                        type,
                        quantity,
                        inventory
                    );

                const movementQuantity =
                    type === INVENTORY_TYPES.ADJUSTMENT
                        ? Math.abs(
                            next.quantity -
                            inventory.quantity
                        )
                        : quantity;

                if (movementQuantity === 0) {
                    return {
                        changed: false,
                        ...this.serialize(inventory)
                    };
                }

                const update = {
                    quantity: next.quantity,

                    reservedQuantity:
                        next.reservedQuantity
                };

                if (type === INVENTORY_TYPES.IMPORT) {
                    update.lastRestockedAt =
                        new Date();
                }

                // Compare-and-set:
                // Chi cap nhat neu ton kho chua thay doi.
                const updated =
                    await Inventory.findOneAndUpdate(
                        {
                            _id: inventory._id,

                            quantity:
                                inventory.quantity,

                            reservedQuantity:
                                inventory.reservedQuantity
                        },
                        {
                            $set: update
                        },
                        {
                            new: true,
                            session,
                            runValidators: true
                        }
                    )
                        .lean()
                        .exec();

                if (!updated) {
                    throw new ConflictError(
                        'Tồn kho vừa thay đổi. Vui lòng thử lại.',
                        ERROR_CODES.STOCK_RESERVATION_FAILED
                    );
                }

                const transaction =
                    new InventoryTransaction({
                        inventoryId: inventory._id,

                        variantId,
                        storeId,
                        type,

                        quantity: movementQuantity,

                        beforeQuantity:
                            inventory.quantity,

                        afterQuantity:
                            updated.quantity,

                        beforeReservedQuantity:
                            inventory.reservedQuantity,

                        afterReservedQuantity:
                            updated.reservedQuantity,

                        orderId,
                        performedBy,
                        note,
                        operationId
                    });

                await transaction.save({ session });

                return {
                    duplicated: false,

                    transactionId:
                        String(transaction._id),

                    ...this.serialize(updated)
                };
            }
        );
    }

    // ==========================
    // IMPORT STOCK
    // ==========================

    async importStock(data, actor) {
        this.assertManager(actor);

        return this.executeMovement({
            ...data,

            type: INVENTORY_TYPES.IMPORT,

            orderId: undefined,

            performedBy: actor.id,

            operationId:
                data.operationId || randomUUID()
        });
    }

    // ==========================
    // EXPORT STOCK
    // ==========================

    async exportStock(data, actor) {
        this.assertManager(actor);

        return this.executeMovement({
            ...data,

            type: INVENTORY_TYPES.EXPORT,

            orderId: undefined,

            performedBy: actor.id,

            operationId:
                data.operationId || randomUUID()
        });
    }

    // ==========================
    // ADJUST STOCK
    // ==========================

    async adjustStock(data, actor) {
        this.assertManager(actor);

        return this.executeMovement({
            ...data,

            quantity: data.newQuantity,

            type: INVENTORY_TYPES.ADJUSTMENT,

            orderId: undefined,

            performedBy: actor.id,

            operationId:
                data.operationId || randomUUID()
        });
    }

    // ==========================
    // RESERVE STOCK
    // ==========================

    async reserveStock(data, options = {}) {
        if (!data.orderId || !options.session) {
            throw new Error(
                'Order ID and transaction are required'
            );
        }

        return this.executeMovement(
            {
                ...data,

                type: INVENTORY_TYPES.RESERVE,

                operationId:
                    `reserve:${data.orderId}:${data.storeId}:${data.variantId}`
            },
            options
        );
    }

    // ==========================
    // RELEASE RESERVED STOCK
    // ==========================

    async releaseStock(data, options = {}) {
        if (!data.orderId || !options.session) {
            throw new Error(
                'Order ID and transaction are required'
            );
        }

        return this.executeMovement(
            {
                ...data,

                type: INVENTORY_TYPES.RELEASE,

                operationId:
                    `release:${data.orderId}:${data.storeId}:${data.variantId}`
            },
            options
        );
    }

    // ==========================
    // CONFIRM SALE
    // ==========================

    async confirmSale(data, options = {}) {
        if (!data.orderId || !options.session) {
            throw new Error(
                'Order ID and transaction are required'
            );
        }

        return this.executeMovement(
            {
                ...data,

                type: INVENTORY_TYPES.SALE,

                operationId:
                    `sale:${data.orderId}:${data.storeId}:${data.variantId}`
            },
            options
        );
    }

    // ==========================
    // RETURN STOCK
    // ==========================

    async returnStock(data, options = {}) {
        if (!data.orderId || !options.session) {
            throw new Error(
                'Order ID and transaction are required'
            );
        }

        return this.executeMovement(
            {
                ...data,

                type: INVENTORY_TYPES.RETURN,

                operationId:
                    `return:${data.orderId}:${data.storeId}:${data.variantId}`
            },
            options
        );
    }

    // ==========================
    // LOW STOCK THRESHOLD
    // ==========================

    async updateStockThreshold(
        inventoryId,
        lowStockThreshold,
        actor
    ) {
        this.assertManager(actor);

        this.assertQuantity(
            lowStockThreshold,
            true
        );

        const inventory =
            await Inventory.findByIdAndUpdate(
                inventoryId,
                {
                    $set: {
                        lowStockThreshold
                    }
                },
                {
                    new: true,
                    runValidators: true
                }
            )
                .lean()
                .exec();

        if (!inventory) {
            throw new NotFoundError(
                'Không tìm thấy tồn kho',
                ERROR_CODES.INVENTORY_NOT_FOUND
            );
        }

        return this.serialize(inventory);
    }

    async getInventoryById(inventoryId, actor) {
        this.assertManager(actor);

        const inventory = await Inventory.findById(
            inventoryId
        )
            .populate('productId', 'name thumbnail')
            .populate('variantId', 'name sku')
            .populate('storeId', 'name storeCode')
            .lean()
            .exec();

        if (!inventory) {
            throw new NotFoundError(
                'Không tìm thấy dữ liệu tồn kho',
                ERROR_CODES.INVENTORY_NOT_FOUND
            );
        }

        return {
            ...inventory,

            availableQuantity:
                inventory.quantity -
                inventory.reservedQuantity
        };
    }

    async getLowStock(query = {}, actor) {
        this.assertManager(actor);

        return this.getInventories(
            {
                ...query,

                lowStock: true
            },
            actor
        );
    }


}

module.exports = new InventoryService();