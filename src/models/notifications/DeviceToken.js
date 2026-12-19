
'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const deviceTokenSchema = new Schema(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        token: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            select: false
        },

        deviceId: {
            type: String,
            required: true,
            trim: true,
            maxlength: 255
        },

        deviceName: {
            type: String,
            trim: true,
            maxlength: 150,
            default: null
        },

        platform: {
            type: String,
            enum: [
                'ANDROID',
                'IOS',
                'WEB'
            ],
            required: true
        },

        appType: {
            type: String,
            enum: [
                'CUSTOMER',
                'MANAGER',
                'SUPPORT',
                'SHIPPER'
            ],
            required: true
        },

        appVersion: {
            type: String,
            trim: true,
            maxlength: 50,
            default: null
        },

        isActive: {
            type: Boolean,
            default: true
        },

        lastActiveAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        collection: 'device_tokens',
        timestamps: true
    }
);

// ==========================================
// INDEXES
// ==========================================

deviceTokenSchema.index(
    {
        userId: 1,
        deviceId: 1,
        appType: 1
    },
    {
        unique: true
    }
);

deviceTokenSchema.index({
    userId: 1,
    isActive: 1
});

deviceTokenSchema.index({
    appType: 1,
    isActive: 1,
    lastActiveAt: -1
});

deviceTokenSchema.set('toJSON', {
    transform: function (doc, ret) {
        delete ret.token;
        delete ret.__v;
        return ret;
    }
});

module.exports =
    mongoose.models.DeviceToken ||
    mongoose.model(
        'DeviceToken',
        deviceTokenSchema
    );
