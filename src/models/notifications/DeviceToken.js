const mongoose = require('mongoose');

const deviceTokenSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        token: {
            type: String,
            required: true,
            unique: true,
            select: false
        },

        deviceId: {
            type: String,
            required: true
        },

        deviceName: String,

        platform: {
            type: String,
            enum: ['ANDROID', 'IOS', 'WEB'],
            required: true
        },

        appType: {
            type: String,
            enum: [
                'CUSTOMER',
                'MANAGER',
                'SUPPORT'
            ],
            required: true
        },

        appVersion: String,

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
        timestamps: true,
        collection: 'device_tokens',
        versionKey: false
    }
);

deviceTokenSchema.index({
    userId: 1,
    isActive: 1
});

deviceTokenSchema.index(
    {
        userId: 1,
        deviceId: 1,
        appType: 1
    },
    { unique: true }
);

module.exports = mongoose.model(
    'DeviceToken',
    deviceTokenSchema
);