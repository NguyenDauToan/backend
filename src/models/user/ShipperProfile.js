
'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const shipperProfileSchema = new Schema(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            unique: true
        },

        employeeCode: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true,
            minlength: 2,
            maxlength: 50
        },

        storeId: {
            type: Schema.Types.ObjectId,
            ref: 'Store',
            required: true
        },

        vehicleType: {
            type: String,
            enum: [
                'MOTORBIKE',
                'BICYCLE',
                'CAR',
                'OTHER'
            ],
            default: 'MOTORBIKE'
        },

        licensePlate: {
            type: String,
            uppercase: true,
            trim: true,
            maxlength: 20,
            default: null
        },

        // ======================================
        // AVAILABILITY
        // ======================================

        isOnline: {
            type: Boolean,
            default: false
        },

        isAvailable: {
            type: Boolean,
            default: false
        },

        // ======================================
        // MULTI-ORDER DELIVERY
        // ======================================

        maxActiveDeliveries: {
            type: Number,
            default: 5,
            min: 1,
            max: 20,
            required: true,
            validate: {
                validator: Number.isSafeInteger,
                message: 'Delivery limit must be an integer'
            }
        },

        activeDeliveryIds: {
            type: [{
                type: Schema.Types.ObjectId,
                ref: 'Delivery',
                required: true
            }],

            default: [],

            validate: {
                validator: function (ids) {
                    if (!Array.isArray(ids)) {
                        return false;
                    }

                    if (ids.length > 20) {
                        return false;
                    }

                    if (ids.some(id => !id)) {
                        return false;
                    }

                    const uniqueIds = new Set(
                        ids.map(id => String(id))
                    );

                    return uniqueIds.size === ids.length;
                },

                message: 'Invalid active delivery list'
            }
        },

        // ======================================
        // ACTIVITY
        // ======================================

        lastActiveAt: {
            type: Date,
            default: null
        },

        lastOnlineAt: {
            type: Date,
            default: null
        },

        lastOfflineAt: {
            type: Date,
            default: null
        },

        hiredAt: {
            type: Date,
            default: Date.now
        },

        note: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: null
        },

        createdBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true
        }
    },
    {
        collection: 'shipper_profiles',
        timestamps: true,
        versionKey: '__v',
        optimisticConcurrency: true
    }
);

// ==========================================
// VALIDATION
// ==========================================

shipperProfileSchema.pre('validate', function () {

    if (!this.isOnline && this.isAvailable) {
        this.invalidate(
            'isAvailable',
            'Offline shipper cannot accept deliveries'
        );
    }

    const activeCount =
        this.activeDeliveryIds?.length ?? 0;

    if (activeCount > this.maxActiveDeliveries) {
        this.invalidate(
            'activeDeliveryIds',
            'Maximum active deliveries exceeded'
        );
    }
});

// ==========================================
// INDEXES
// ==========================================

shipperProfileSchema.index({
    storeId: 1,
    isOnline: 1,
    isAvailable: 1
});

shipperProfileSchema.index({
    lastActiveAt: -1
});

// One delivery cannot belong to two profiles.

shipperProfileSchema.index(
    { activeDeliveryIds: 1 },
    {
        name: 'unique_active_delivery_owner',
        unique: true,

        partialFilterExpression: {
            'activeDeliveryIds.0': {
                $exists: true
            }
        }
    }
);

// ==========================================
// VIRTUALS
// ==========================================

shipperProfileSchema
    .virtual('activeDeliveryCount')
    .get(function () {
        return this.activeDeliveryIds?.length ?? 0;
    });

shipperProfileSchema
    .virtual('remainingCapacity')
    .get(function () {
        return Math.max(
            0,
            this.maxActiveDeliveries -
                (this.activeDeliveryIds?.length ?? 0)
        );
    });

shipperProfileSchema
    .virtual('isDelivering')
    .get(function () {
        return (
            this.activeDeliveryIds?.length ?? 0
        ) > 0;
    });

shipperProfileSchema
    .virtual('canAcceptDelivery')
    .get(function () {
        return (
            this.isOnline &&
            this.isAvailable &&
            (this.activeDeliveryIds?.length ?? 0) <
                this.maxActiveDeliveries
        );
    });

// ==========================================
// SERIALIZATION
// ==========================================

shipperProfileSchema.set('toJSON', {
    virtuals: true,

    transform: function (doc, ret) {
        delete ret.__v;
        return ret;
    }
});

module.exports =
    mongoose.models.ShipperProfile ||
    mongoose.model(
        'ShipperProfile',
        shipperProfileSchema
    );
