const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema({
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

    quantity: {
        type: Number,
        required: true,
        min: 1,
        max: 999,
        validate: Number.isSafeInteger
    },

    isSelected: {
        type: Boolean,
        default: true
    },

    addedAt: {
        type: Date,
        default: Date.now
    }
});

const cartSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            unique: true
        },

        items: {
            type: [cartItemSchema],
            default: [],
            validate: {
                validator: items => items.length <= 100,
                message: 'Cart cannot exceed 100 items'
            }
        },

        voucherId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Voucher',
            default: null
        }
    },
    {
        timestamps: true,
        collection: 'carts',
        optimisticConcurrency: true
    }
);

module.exports = mongoose.model('Cart', cartSchema);