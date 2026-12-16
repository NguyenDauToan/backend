const mongoose = require('mongoose');

const voucherUsageSchema = new mongoose.Schema(
    {
        voucherId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Voucher',
            required: true
        },

        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Order',
            required: true
        },

        discountAmount: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        status: {
            type: String,
            enum: [
                'RESERVED',
                'USED',
                'CANCELLED'
            ],
            default: 'RESERVED'
        },

        usedAt: Date,

        cancelledAt: Date
    },
    {
        timestamps: true,
        collection: 'voucher_usages',
        versionKey: false
    }
);

voucherUsageSchema.index(
    { voucherId: 1, orderId: 1 },
    { unique: true }
);

voucherUsageSchema.index({
    voucherId: 1,
    userId: 1,
    status: 1
});

module.exports = mongoose.model(
    'VoucherUsage',
    voucherUsageSchema
);