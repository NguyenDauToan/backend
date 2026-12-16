const mongoose = require('mongoose');

const deliverySchema = new mongoose.Schema(
    {
        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Order',
            required: true,
            unique: true
        },

        storeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Store',
            required: true
        },

        trackingCode: {
            type: String,
            required: true,
            unique: true
        },

        provider: {
            type: String,
            default: 'INTERNAL'
        },

        driverName: String,

        driverPhone: String,

        distanceMeters: {
            type: Number,
            default: 0,
            min: 0
        },

        estimatedDurationSeconds: {
            type: Number,
            default: 0,
            min: 0
        },

        shippingFee: {
            type: Number,
            default: 0,
            min: 0,
            validate: Number.isSafeInteger
        },

        currentLocation: {
            type: {
                type: String,
                enum: ['Point']
            },

            coordinates: {
                type: [Number],
                default: undefined,
                validate: value =>
                    value.length === 2 &&
                    value[0] >= -180 &&
                    value[0] <= 180 &&
                    value[1] >= -90 &&
                    value[1] <= 90
            }
        },

        status: {
            type: String,
            enum: [
                'PENDING',
                'ASSIGNED',
                'PICKED_UP',
                'IN_TRANSIT',
                'DELIVERED',
                'FAILED',
                'CANCELLED'
            ],
            default: 'PENDING'
        },

        estimatedDeliveryAt: Date,

        pickedUpAt: Date,

        deliveredAt: Date,

        lastLocationUpdatedAt: Date,

        proofOfDelivery: String,

        failureReason: String
    },
    {
        timestamps: true,
        collection: 'deliveries',
        versionKey: false
    }
);

deliverySchema.index({
    status: 1,
    updatedAt: -1
});

deliverySchema.index({
    storeId: 1,
    status: 1
});

module.exports = mongoose.model(
    'Delivery',
    deliverySchema
);