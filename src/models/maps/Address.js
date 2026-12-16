const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        recipientName: {
            type: String,
            required: true,
            trim: true
        },

        phone: {
            type: String,
            required: true
        },

        province: {
            type: String,
            required: true
        },

        district: {
            type: String,
            default: ''
        },

        ward: {
            type: String,
            required: true
        },

        addressDetail: {
            type: String,
            required: true
        },

        formattedAddress: String,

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
                validate: {
                    validator: value =>
                        value.length === 2 &&
                        value[0] >= -180 &&
                        value[0] <= 180 &&
                        value[1] >= -90 &&
                        value[1] <= 90,

                    message: 'Invalid coordinates'
                }
            }
        },

        label: {
            type: String,
            enum: ['HOME', 'WORK', 'OTHER'],
            default: 'HOME'
        },

        isDefault: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true,
        collection: 'addresses',
        versionKey: false
    }
);

addressSchema.index({
    userId: 1,
    createdAt: -1
});

addressSchema.index(
    { userId: 1, isDefault: 1 },
    {
        unique: true,
        partialFilterExpression: {
            isDefault: true
        }
    }
);

addressSchema.index({
    location: '2dsphere'
});

module.exports = mongoose.model(
    'Address',
    addressSchema
);