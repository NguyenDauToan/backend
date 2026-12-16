const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema(
    {
        customerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        supportId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },

        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Order',
            default: null
        },

        subject: {
            type: String,
            default: 'Customer Support'
        },

        lastMessage: {
            type: String,
            default: ''
        },

        lastMessageAt: {
            type: Date,
            default: Date.now
        },

        customerUnreadCount: {
            type: Number,
            default: 0,
            min: 0
        },

        supportUnreadCount: {
            type: Number,
            default: 0,
            min: 0
        },

        status: {
            type: String,
            enum: [
                'WAITING',
                'OPEN',
                'RESOLVED',
                'CLOSED'
            ],
            default: 'WAITING'
        },

        closedAt: Date
    },
    {
        timestamps: true,
        collection: 'conversations',
        versionKey: false
    }
);

conversationSchema.index({
    customerId: 1,
    lastMessageAt: -1
});

conversationSchema.index({
    supportId: 1,
    status: 1,
    lastMessageAt: -1
});

conversationSchema.index({
    status: 1,
    lastMessageAt: -1
});

module.exports = mongoose.model(
    'Conversation',
    conversationSchema
);