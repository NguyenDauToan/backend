const mongoose = require('mongoose');

const refreshTokenSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        tokenHash: {
            type: String,
            required: true,
            unique: true,
            select: false
        },

        deviceId: {
            type: String,
            default: null
        },

        deviceName: {
            type: String,
            default: null
        },
        clientType: {
            type: String,
            enum: ['WEB', 'MOBILE'],
            default: null
        },
        ipAddress: {
            type: String,
            default: null
        },

        userAgent: {
            type: String,
            default: null
        },

        expiresAt: {
            type: Date,
            required: true
        },

        revokedAt: {
            type: Date,
            default: null
        },

        lastUsedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        collection: 'refresh_tokens',
        versionKey: false
    }
);

refreshTokenSchema.index({
    userId: 1,
    revokedAt: 1
});

refreshTokenSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

module.exports = mongoose.model(
    'RefreshToken',
    refreshTokenSchema
);