const mongoose = require('mongoose');

const voucherSchema = new mongoose.Schema(
    {
        code: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true
        },

        name: {
            type: String,
            required: true
        },

        description: String,

        discountType: {
            type: String,
            enum: [
                'PERCENTAGE',
                'FIXED_AMOUNT',
                'FREE_SHIPPING'
            ],
            required: true
        },

        discountValue: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        maxDiscountAmount: {
            type: Number,
            default: null,
            min: 0
        },

        minOrderAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        usageLimit: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isSafeInteger
        },

        usedCount: {
            type: Number,
            default: 0,
            min: 0
        },

        usageLimitPerUser: {
            type: Number,
            default: 1,
            min: 1,
            validate: Number.isSafeInteger
        },

        applicableProducts: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product'
        }],

        applicableCategories: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Category'
        }],

        startAt: {
            type: Date,
            required: true
        },

        endAt: {
            type: Date,
            required: true
        },

        isActive: {
            type: Boolean,
            default: true
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        }
    },
    {
        timestamps: true,
        collection: 'vouchers',
        versionKey: false
    }
);

voucherSchema.pre('validate', function () {
    if (
        this.discountType === 'PERCENTAGE' &&
        this.discountValue > 100
    ) {
        this.invalidate(
            'discountValue',
            'Percentage cannot exceed 100'
        );
    }

    if (this.endAt <= this.startAt) {
        this.invalidate(
            'endAt',
            'End date must be after start date'
        );
    }
});

voucherSchema.index({
    isActive: 1,
    endAt: 1,
    startAt: 1
});

module.exports = mongoose.model(
    'Voucher',
    voucherSchema
);