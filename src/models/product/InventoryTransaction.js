const mongoose = require('mongoose');

const inventoryTransactionSchema = new mongoose.Schema(
    {
        inventoryId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Inventory',
            required: true
        },

        variantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'ProductVariant',
            required: true
        },

        storeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Store',
            required: true
        },

        type: {
            type: String,
            enum: [
                'IMPORT',
                'EXPORT',
                'RESERVE',
                'RELEASE',
                'SALE',
                'RETURN',
                'ADJUSTMENT'
            ],
            required: true
        },

        quantity: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isSafeInteger
        },

        beforeQuantity: {
            type: Number,
            required: true,
            min: 0
        },

        afterQuantity: {
            type: Number,
            required: true,
            min: 0
        },

        beforeReservedQuantity: {
            type: Number,
            required: true,
            min: 0
        },

        afterReservedQuantity: {
            type: Number,
            required: true,
            min: 0
        },

        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Order',
            default: null
        },

        performedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },

        note: {
            type: String,
            default: ''
        },

        operationId: {
            type: String,
            required: true,
        }
    },
    {
        timestamps: {
            createdAt: true,
            updatedAt: false
        },
        collection: 'inventory_transactions',
        versionKey: false
    }
);

inventoryTransactionSchema.index({
    inventoryId: 1,
    createdAt: -1
});

inventoryTransactionSchema.index({
    storeId: 1,
    createdAt: -1
});

inventoryTransactionSchema.index(
    {
        operationId: 1
    },
    {
        unique: true
    }
);

inventoryTransactionSchema.index({
    orderId: 1
});

module.exports = mongoose.model(
    'InventoryTransaction',
    inventoryTransactionSchema
);