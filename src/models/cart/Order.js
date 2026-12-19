const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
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

    productName: {
        type: String,
        required: true
    },

    variantName: String,

    sku: String,

    image: String,

    unitPrice: {
        type: Number,
        required: true,
        min: 0,
        validate: Number.isSafeInteger
    },

    quantity: {
        type: Number,
        required: true,
        min: 1,
        validate: Number.isSafeInteger
    },

    subtotal: {
        type: Number,
        required: true,
        min: 0,
        validate: Number.isSafeInteger
    }
});

const shippingAddressSchema = new mongoose.Schema(
    {
        recipientName: {
            type: String,
            required: true
        },

        phone: {
            type: String,
            required: true
        },

        province: String,
        district: String,
        ward: String,

        addressDetail: {
            type: String,
            required: true
        },

        latitude: {
            type: Number,
            min: -90,
            max: 90
        },

        longitude: {
            type: Number,
            min: -180,
            max: 180
        }
    },
    { _id: false }
);

const orderSchema = new mongoose.Schema(
    {
        orderCode: {
            type: String,
            required: true,
            unique: true
        },

        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        storeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Store',
            required: true
        },

        items: {
            type: [orderItemSchema],
            required: true,
            validate: items =>
                items.length > 0 && items.length <= 100
        },

        shippingAddress: {
            type: shippingAddressSchema,
            required: true
        },

        subtotal: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        discountAmount: {
            type: Number,
            default: 0,
            min: 0,
            validate: Number.isSafeInteger
        },

        shippingFee: {
            type: Number,
            default: 0,
            min: 0,
            validate: Number.isSafeInteger
        },

        totalAmount: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        currency: {
            type: String,
            default: 'VND',
            enum: ['VND']
        },

        voucherId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Voucher',
            default: null
        },

        voucherCode: {
            type: String,
            default: null
        },

        paymentMethod: {
            type: String,
            enum: [
                'COD',
                'BANK_TRANSFER',
                'MOMO',
                'VNPAY',
                'ZALOPAY'
            ],
            required: true
        },

        paymentStatus: {
            type: String,
            enum: [
                'UNPAID',
                'PAID',
                'FAILED',
                'PARTIALLY_REFUNDED',
                'REFUNDED'
            ],
            default: 'UNPAID'
        },

        status: {
            type: String,
            enum: [
                'PENDING',
                'CONFIRMED',
                'PROCESSING',
                'PACKED',
                'SHIPPING',
                'DELIVERED',
                'COMPLETED',
                'CANCELLED',
                'RETURNED'
            ],
            default: 'PENDING'
        },

        customerNote: {
            type: String,
            default: '',
            maxlength: 1000
        },

        cancellationReason: {
            type: String,
            default: null
        },
        expiresAt: {
            type: Date,
            default: null
        },
        confirmedAt: Date,
        shippedAt: Date,
        deliveredAt: Date,
        completedAt: Date,
        cancelledAt: Date,

        idempotencyKey: {
            type: String,
            required: true
        }
    },
    {
        timestamps: true,
        collection: 'orders',
        optimisticConcurrency: true
    }
);

orderSchema.index({
    userId: 1,
    createdAt: -1
});

orderSchema.index({
    status: 1,
    createdAt: -1
});

orderSchema.index({
    storeId: 1,
    status: 1,
    createdAt: -1
});

orderSchema.index({
    paymentStatus: 1,
    createdAt: -1
});
orderSchema.index(
    {
        userId: 1,
        idempotencyKey: 1
    },
    {
        unique: true
    }
);

orderSchema.index({
    status: 1,
    completedAt: 1
});
orderSchema.index({
    status: 1,
    paymentStatus: 1,
    expiresAt: 1
});
module.exports = mongoose.model('Order', orderSchema);