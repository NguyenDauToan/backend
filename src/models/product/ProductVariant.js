const mongoose = require('mongoose');

const productVariantSchema = new mongoose.Schema(
    {
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product',
            required: true
        },

        sku: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        attributes: {
            type: Map,
            of: String,
            default: {}
        },

        price: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        originalPrice: {
            type: Number,
            default: 0,
            min: 0,
            validate: Number.isSafeInteger
        },

        costPrice: {
            type: Number,
            default: 0,
            min: 0,
            select: false,
            validate: Number.isSafeInteger
        },

        image: {
            type: String,
            default: null
        },

        barcode: {
            type: String,
            trim: true
        },

        weight: {
            type: Number,
            default: 0,
            min: 0
        },

        isDefault: {
            type: Boolean,
            default: false
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true,
        collection: 'product_variants',
        versionKey: false
    }
);

productVariantSchema.index({
    productId: 1,
    isActive: 1
});

productVariantSchema.index(
    { productId: 1, isDefault: 1 },
    {
        unique: true,
        partialFilterExpression: {
            isDefault: true
        }
    }
);

module.exports = mongoose.model(
    'ProductVariant',
    productVariantSchema
);