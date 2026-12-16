const mongoose = require('mongoose');

const settingSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        value: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },

        group: {
            type: String,
            enum: [
                'GENERAL',
                'ORDER',
                'PAYMENT',
                'DELIVERY',
                'NOTIFICATION',
                'APP',
                'SYSTEM'
            ],
            default: 'GENERAL'
        },

        description: {
            type: String,
            default: ''
        },

        isPublic: {
            type: Boolean,
            default: false
        },

        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        }
    },
    {
        timestamps: true,
        collection: 'settings',
        versionKey: false
    }
);

settingSchema.index({
    group: 1,
    isPublic: 1
});

module.exports = mongoose.model(
    'Setting',
    settingSchema
);