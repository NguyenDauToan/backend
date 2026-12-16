const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150
        },

        slug: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        description: {
            type: String,
            default: ''
        },

        image: {
            type: String,
            default: null
        },

        parentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Category',
            default: null
        },

        sortOrder: {
            type: Number,
            default: 0,
            min: 0
        },

        isActive: {
            type: Boolean,
            default: true
        },

        deletedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        collection: 'categories',
        versionKey: false
    }
);

categorySchema.index({
    parentId: 1,
    isActive: 1,
    sortOrder: 1
});

module.exports = mongoose.model(
    'Category',
    categorySchema
);