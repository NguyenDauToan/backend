const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 250
        },

        slug: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        categoryId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Category',
            required: true
        },

        description: {
            type: String,
            default: ''
        },

        shortDescription: {
            type: String,
            default: '',
            maxlength: 500
        },

        thumbnail: {
            type: String,
            default: null
        },

        images: {
            type: [String],
            default: []
        },

        price: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        originalPrice: {
            type: Number,
            min: 0,
            default: 0,
            validate: Number.isSafeInteger
        },

        brand: {
            type: String,
            trim: true,
            default: ''
        },

        tags: {
            type: [String],
            default: []
        },

        specifications: {
            type: Map,
            of: String,
            default: {}
        },

        hasVariants: {
            type: Boolean,
            default: false
        },

        soldCount: {
            type: Number,
            default: 0,
            min: 0
        },

        viewCount: {
            type: Number,
            default: 0,
            min: 0
        },

        averageRating: {
            type: Number,
            default: 0,
            min: 0,
            max: 5
        },

        reviewCount: {
            type: Number,
            default: 0,
            min: 0
        },

        isFeatured: {
            type: Boolean,
            default: false
        },

        status: {
            type: String,
            enum: ['DRAFT', 'ACTIVE', 'INACTIVE'],
            default: 'DRAFT'
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        deletedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        collection: 'products',
        versionKey: false
    }
);

productSchema.index({
    name: 'text',
    description: 'text',
    tags: 'text'
}, {
    default_language: 'none',
    weights: {
        name: 10,
        tags: 5,
        description: 1
    }
});

productSchema.index({
    categoryId: 1,
    status: 1,
    createdAt: -1
});

productSchema.index({
    status: 1,
    price: 1
});

productSchema.index({
    status: 1,
    soldCount: -1
});

productSchema.index({
    status: 1,
    isFeatured: 1,
    createdAt: -1
});

module.exports = mongoose.model(
    'Product',
    productSchema
);