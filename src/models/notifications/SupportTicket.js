const mongoose = require('mongoose');

const supportTicketSchema = new mongoose.Schema(
    {
        ticketCode: {
            type: String,
            required: true,
            unique: true
        },

        customerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        assignedTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },

        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Order',
            default: null
        },

        conversationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Conversation',
            default: null
        },

        subject: {
            type: String,
            required: true,
            maxlength: 200
        },

        description: {
            type: String,
            required: true,
            maxlength: 5000
        },

        category: {
            type: String,
            enum: [
                'ORDER',
                'PAYMENT',
                'DELIVERY',
                'REFUND',
                'PRODUCT',
                'ACCOUNT',
                'OTHER'
            ],
            default: 'OTHER'
        },

        priority: {
            type: String,
            enum: [
                'LOW',
                'MEDIUM',
                'HIGH',
                'URGENT'
            ],
            default: 'MEDIUM'
        },

        status: {
            type: String,
            enum: [
                'OPEN',
                'IN_PROGRESS',
                'WAITING_CUSTOMER',
                'RESOLVED',
                'CLOSED'
            ],
            default: 'OPEN'
        },

        resolution: {
            type: String,
            default: null
        },

        resolvedAt: Date,

        closedAt: Date
    },
    {
        timestamps: true,
        collection: 'support_tickets',
        versionKey: false
    }
);

supportTicketSchema.index({
    customerId: 1,
    createdAt: -1
});

supportTicketSchema.index({
    assignedTo: 1,
    status: 1,
    createdAt: -1
});

supportTicketSchema.index({
    status: 1,
    priority: 1,
    createdAt: -1
});

module.exports = mongoose.model(
    'SupportTicket',
    supportTicketSchema
);