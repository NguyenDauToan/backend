const mongoose = require('mongoose');

const inventorySchema = new mongoose.Schema(
    {
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product',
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

        quantity: {
            type: Number,
            default: 0,
            min: 0,
            validate: Number.isSafeInteger
        },

        reservedQuantity: {
            type: Number,
            default: 0,
            min: 0,
            validate: Number.isSafeInteger
        },

        lowStockThreshold: {
            type: Number,
            default: 10,
            min: 0,
            validate: Number.isSafeInteger
        },

        lastRestockedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        collection: 'inventories',
        versionKey: false,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

inventorySchema.virtual('availableQuantity').get(
    function () {
        return this.quantity - this.reservedQuantity;
    }
);

inventorySchema.index(
    { variantId: 1, storeId: 1 },
    { unique: true }
);

inventorySchema.index({
    storeId: 1,
    productId: 1
});

module.exports = mongoose.model(
    'Inventory',
    inventorySchema
);