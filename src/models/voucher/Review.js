const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product',
            required: true
        },

        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Order',
            required: true
        },

        rating: {
            type: Number,
            required: true,
            min: 1,
            max: 5,
            validate: Number.isInteger
        },

        comment: {
            type: String,
            default: '',
            maxlength: 2000
        },

        images: {
            type: [String],
            default: [],
            validate: images => images.length <= 5
        },

        status: {
            type: String,
            enum: [
                'PENDING',
                'APPROVED',
                'REJECTED',
                'HIDDEN'
            ],
            default: 'PENDING'
        },

        reply: {
            content: String,

            repliedBy: {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'User'
            },

            repliedAt: Date
        }
    },
    {
        timestamps: true,
        collection: 'reviews',
        versionKey: false
    }
);

reviewSchema.index(
    { userId: 1, productId: 1, orderId: 1 },
    { unique: true }
);

reviewSchema.index({
    productId: 1,
    status: 1,
    createdAt: -1
});

reviewSchema.index({
    status: 1, 
    createdAt: -1
});

module.exports = mongoose.model(
    'Review',
    reviewSchema
);