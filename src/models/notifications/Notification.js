const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        title: {
            type: String,
            required: true,
            maxlength: 200
        },

        content: {
            type: String,
            required: true,
            maxlength: 2000
        },

        type: {
            type: String,
            enum: [
                'ORDER',
                'PAYMENT',
                'DELIVERY',
                'PROMOTION',
                'CHAT',
                'SYSTEM',
                'SUPPORT'
            ],
            required: true
        },

        referenceId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        image: {
            type: String,
            default: null
        },

        deepLink: {
            type: String,
            default: null
        },

        isRead: {
            type: Boolean,
            default: false
        },

        readAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        collection: 'notifications',
        versionKey: false
    }
);

notificationSchema.index({
    userId: 1,
    createdAt: -1
});

notificationSchema.index({
    userId: 1,
    isRead: 1,
    createdAt: -1
});

module.exports = mongoose.model(
    'Notification',
    notificationSchema
);