
'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const DELIVERY_STATUSES = [
    'PENDING',
    'AVAILABLE',
    'ASSIGNED',
    'PICKED_UP',
    'IN_TRANSIT',
    'DELIVERED',
    'FAILED',
    'CANCELLED'
];

const ACTIVE_DELIVERY_STATUSES = [
    'ASSIGNED',
    'PICKED_UP',
    'IN_TRANSIT'
];

// ==========================================
// GEOJSON SCHEMA
// ==========================================

const locationSchema = new Schema(
    {
        type: {
            type: String,
            enum: ['Point'],
            default: 'Point',
            required: true
        },

        coordinates: {
            type: [Number],
            required: true,

            validate: {
                validator: function (coordinates) {

                    if (
                        !Array.isArray(coordinates) ||
                        coordinates.length !== 2
                    ) {
                        return false;
                    }

                    const [longitude, latitude] =
                        coordinates;

                    return (
                        Number.isFinite(longitude) &&
                        Number.isFinite(latitude) &&
                        longitude >= -180 &&
                        longitude <= 180 &&
                        latitude >= -90 &&
                        latitude <= 90
                    );
                },

                message: 'Invalid GPS coordinates'
            }
        }
    },
    {
        _id: false
    }
);

// ==========================================
// DELIVERY SCHEMA
// ==========================================

const deliverySchema = new Schema(
    {
        orderId: {
            type: Schema.Types.ObjectId,
            ref: 'Order',
            required: true,
            unique: true
        },

        storeId: {
            type: Schema.Types.ObjectId,
            ref: 'Store',
            required: true
        },

        shipperId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },

        trackingCode: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true
        },

        provider: {
            type: String,
            enum: ['INTERNAL'],
            default: 'INTERNAL'
        },

        // Giu lai de tuong thich voi service cu

        driverName: {
            type: String,
            trim: true,
            maxlength: 100,
            default: null
        },

        driverPhone: {
            type: String,
            trim: true,
            maxlength: 20,
            default: null
        },

        distanceMeters: {
            type: Number,
            min: 0,
            default: 0
        },

        estimatedDurationSeconds: {
            type: Number,
            min: 0,
            default: 0
        },

        shippingFee: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        status: {
            type: String,
            enum: DELIVERY_STATUSES,
            default: 'PENDING',
            required: true
        },

        // ==================================
        // SHIPPER ACCEPTANCE
        // ==================================

        availableAt: {
            type: Date,
            default: null
        },

        acceptedAt: {
            type: Date,
            default: null
        },

        releasedAt: {
            type: Date,
            default: null
        },

        releaseCount: {
            type: Number,
            min: 0,
            default: 0,
            validate: Number.isSafeInteger
        },

        // ==================================
        // DELIVERY TIMELINE
        // ==================================

        estimatedDeliveryAt: {
            type: Date,
            default: null
        },

        pickedUpAt: {
            type: Date,
            default: null
        },

        startedAt: {
            type: Date,
            default: null
        },

        deliveredAt: {
            type: Date,
            default: null
        },

        failedAt: {
            type: Date,
            default: null
        },

        cancelledAt: {
            type: Date,
            default: null
        },

        // ==================================
        // GPS TRACKING
        // ==================================

        currentLocation: {
            type: locationSchema,
            default: undefined
        },

        lastLocationUpdatedAt: {
            type: Date,
            default: null
        },

        // ==================================
        // DELIVERY CONFIRMATION
        // ==================================

        proofOfDelivery: {
            type: String,
            trim: true,
            maxlength: 2048,
            default: null
        },

        recipientName: {
            type: String,
            trim: true,
            maxlength: 100,
            default: null
        },

        deliveryNote: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: null
        },

        failureReason: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: null
        },

        // ==================================
        // COD REPORT
        // ==================================

        codCollectedAmount: {
            type: Number,
            min: 0,
            default: 0,
            validate: Number.isSafeInteger
        },

        codReportedAt: {
            type: Date,
            default: null
        },

        codReconciledAt: {
            type: Date,
            default: null
        },

        codReconciledBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            default: null
        }
    },
    {
        collection: 'deliveries',
        timestamps: true,
        versionKey: '__v',
        optimisticConcurrency: true
    }
);

// ==========================================
// VALIDATION
// ==========================================

deliverySchema.pre('validate', function () {

    if (
        this.status === 'AVAILABLE' &&
        this.shipperId
    ) {
        this.invalidate(
            'shipperId',
            'Available delivery cannot have a shipper'
        );
    }

    if (
        this.codCollectedAmount > 0 &&
        !this.codReportedAt
    ) {
        this.invalidate(
            'codReportedAt',
            'COD report date is required'
        );
    }

    if (
        this.codReconciledAt &&
        !this.codReconciledBy
    ) {
        this.invalidate(
            'codReconciledBy',
            'COD reconciliation requires a manager'
        );
    }
});

// ==========================================
// INDEXES
// ==========================================

// Tim don kha dung theo chi nhanh

deliverySchema.index({
    storeId: 1,
    status: 1,
    availableAt: 1,
    _id: 1
});

// Lich su giao hang cua shipper

deliverySchema.index({
    shipperId: 1,
    createdAt: -1,
    _id: -1
});

// Moi shipper chi co mot don dang giao

deliverySchema.index(
    {
        shipperId: 1,
        status: 1,
        createdAt: -1,
        _id: -1
    },
    {
        name: 'shipper_delivery_status_lookup'
    }
);

// GPS

deliverySchema.index({
    currentLocation: '2dsphere'
});

// Quan ly giao hang

deliverySchema.index({
    status: 1,
    updatedAt: -1
});

// Doi soat COD

deliverySchema.index({
    storeId: 1,
    codReconciledAt: 1,
    codReportedAt: -1
});

// ==========================================
// VIRTUALS
// ==========================================

deliverySchema.virtual('isActiveDelivery')
    .get(function () {
        return ACTIVE_DELIVERY_STATUSES.includes(
            this.status
        );
    });

deliverySchema.virtual('isAvailable')
    .get(function () {
        return (
            this.status === 'AVAILABLE' &&
            !this.shipperId
        );
    });

deliverySchema.set('toJSON', {
    virtuals: true,

    transform: function (doc, ret) {
        delete ret.__v;
        return ret;
    }
});

module.exports =
    mongoose.models.Delivery ||
    mongoose.model('Delivery', deliverySchema);
