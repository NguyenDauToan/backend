const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        phone: {
            type: String,
            trim: true
        },

        passwordHash: {
            type: String,

            required: function () {
                return this.authProviders.includes('LOCAL');
            },

            select: false
        },

        avatar: {
            type: String,
            default: null
        },

        gender: {
            type: String,
            enum: ['MALE', 'FEMALE', 'OTHER'],
            default: null
        },

        dateOfBirth: {
            type: Date,
            default: null
        },

        role: {
            type: String,
            enum: ['CUSTOMER', 'SUPPORT', 'MANAGER'],
            default: 'CUSTOMER'
        },

        status: {
            type: String,
            enum: ['ACTIVE', 'INACTIVE', 'BLOCKED'],
            default: 'ACTIVE'
        },

        isEmailVerified: {
            type: Boolean,
            default: false
        },

        isPhoneVerified: {
            type: Boolean,
            default: false
        },

        lastLoginAt: {
            type: Date,
            default: null
        },

        passwordChangedAt: {
            type: Date,
            default: null
        },

        deletedAt: {
            type: Date,
            default: null
        },
        authProviders: {
            type: [{
                type: String,

                enum: [
                    'LOCAL',
                    'GOOGLE'
                ]
            }],

            default: ['LOCAL'],

            validate: {
                validator: function (providers) {
                    return (
                        Array.isArray(providers) &&
                        providers.length > 0 &&
                        new Set(providers).size === providers.length
                    );
                },

                message: 'Authentication providers không hợp lệ'
            }
        },

        googleId: {
            type: String,

            trim: true,

            select: false
        },

        googleLinkedAt: {
            type: Date,

            default: null
        },
    },
    {
        timestamps: true,
        collection: 'users',
        versionKey: false
    }
);

userSchema.index(
    { phone: 1 },
    {
        unique: true,
        partialFilterExpression: {
            phone: { $type: 'string' }
        }
    }
);
userSchema.pre('validate', function () {
    const providers = this.authProviders || [];

    if (
        providers.includes('GOOGLE') &&
        !this.googleId
    ) {
        this.invalidate(
            'googleId',

            'Google ID là bắt buộc'
        );
    }
});
userSchema.index({ role: 1, status: 1 });
userSchema.index({ createdAt: -1 });

module.exports = mongoose.model('User', userSchema);