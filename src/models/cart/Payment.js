const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
    {
        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Order',
            required: true
        },

        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        paymentCode: {
            type: String,
            required: true,
            unique: true
        },

        transactionId: {
            type: String
        },

        provider: {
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

        type: {
            type: String,
            enum: ['PAYMENT', 'REFUND'],
            default: 'PAYMENT'
        },

        parentPaymentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Payment',
            default: null
        },

        amount: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        currency: {
            type: String,
            enum: ['VND'],
            default: 'VND'
        },

        status: {
            type: String,
            enum: [
                'PENDING',
                'SUCCESS',
                'FAILED',
                'CANCELLED'
            ],
            default: 'PENDING'
        },

        failureReason: {
            type: String,
            default: null
        },

        processedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        collection: 'payments',
        versionKey: false
    }
);

paymentSchema.index({
    orderId: 1,
    createdAt: -1
});
paymentSchema.index(
    {
        orderId: 1,
        type: 1
    },
    {
        unique: true,

        partialFilterExpression: {
            type: 'PAYMENT'
        }
    }
);
paymentSchema.index(
    { provider: 1, transactionId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            transactionId: { $type: 'string' }
        }
    }
);

paymentSchema.index({
    status: 1,
    createdAt: -1
});
paymentSchema.index({
    status: 1,
    processedAt: 1
});
module.exports = mongoose.model(
    'Payment',
    paymentSchema
);