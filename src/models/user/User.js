
'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const userSchema = new Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 100
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: 255
        },

        phone: {
            type: String,
            trim: true,
            default: null,
            maxlength: 20
        },

        passwordHash: {
            type: String,
            select: false,
            required: function () {
                return this.authProviders.includes('LOCAL');
            }
        },

        authProviders: {
            type: [{
                type: String,
                enum: ['LOCAL', 'GOOGLE']
            }],
            default: ['LOCAL'],
            validate: {
                validator: function (providers) {
                    return providers.length > 0 &&
                        new Set(providers).size === providers.length;
                },
                message: 'Invalid authentication providers'
            }
        },

        googleId: {
            type: String,
            trim: true,
            select: false,
            default: null
        },

        googleLinkedAt: {
            type: Date,
            default: null
        },

        avatar: {
            type: String,
            default: null,
            trim: true
        },

        gender: {
            type: String,
            enum: ['MALE', 'FEMALE', 'OTHER'],
            default: 'OTHER'
        },

        dateOfBirth: {
            type: Date,
            default: null
        },

        role: {
            type: String,
            enum: [
                'CUSTOMER',
                'SUPPORT',
                'MANAGER',
                'SHIPPER'
            ],
            default: 'CUSTOMER',
            required: true
        },

        status: {
            type: String,
            enum: [
                'ACTIVE',
                'INACTIVE',
                'BLOCKED'
            ],
            default: 'ACTIVE',
            required: true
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
        }
    },
    {
        collection: 'users',
        timestamps: true,
        versionKey: '__v',
        optimisticConcurrency: true
    }
);

// ==========================================
// VALIDATION
// ==========================================

userSchema.pre('validate', function () {

    const providers = this.authProviders || [];

    if (
        this.role !== 'CUSTOMER' &&
        providers.includes('GOOGLE')
    ) {
        this.invalidate(
            'authProviders',
            'Staff accounts cannot use Google authentication'
        );
    }

    if (
        providers.includes('GOOGLE') &&
        (this.isNew || this.isSelected('googleId')) &&
        !this.googleId
    ) {
        this.invalidate(
            'googleId',
            'Google ID is required'
        );
    }
});

// ==========================================
// INDEXES
// ==========================================

userSchema.index(
    { phone: 1 },
    {
        unique: true,
        partialFilterExpression: {
            phone: { $type: 'string' }
        }
    }
);

userSchema.index(
    { googleId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            googleId: { $type: 'string' }
        }
    }
);

userSchema.index({
    role: 1,
    status: 1,
    deletedAt: 1
});

userSchema.index({
    createdAt: -1
});

// ==========================================
// SERIALIZATION
// ==========================================

userSchema.set('toJSON', {
    transform: function (doc, ret) {
        delete ret.passwordHash;
        delete ret.googleId;
        delete ret.__v;

        return ret;
    }
});

module.exports =
    mongoose.models.User ||
    mongoose.model('User', userSchema);
