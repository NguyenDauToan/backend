const mongoose = require('mongoose');

const storeSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        storeCode: {
            type: String,
            required: true,
            unique: true,
            uppercase: true
        },

        phone: String,

        email: String,

        address: {
            type: String,
            required: true
        },

        googlePlaceId: String,

        location: {
            type: {
                type: String,
                enum: ['Point'],
                default: 'Point'
            },

            coordinates: {
                type: [Number],
                required: true,
                validate: value =>
                    value.length === 2 &&
                    value[0] >= -180 &&
                    value[0] <= 180 &&
                    value[1] >= -90 &&
                    value[1] <= 90
            }
        },

        managerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },

        openingTime: {
            type: String,
            default: '08:00',
            match: /^([01]\d|2[0-3]):[0-5]\d$/
        },

        closingTime: {
            type: String,
            default: '22:00',
            match: /^([01]\d|2[0-3]):[0-5]\d$/
        },

        deliveryRadiusKm: {
            type: Number,
            default: 10,
            min: 0
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true,
        collection: 'stores',
        versionKey: false
    }
);

storeSchema.index({
    location: '2dsphere'
});

storeSchema.index({
    managerId: 1,
    isActive: 1
});

module.exports = mongoose.model('Store', storeSchema);