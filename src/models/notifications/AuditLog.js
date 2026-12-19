
'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const auditLogSchema = new Schema(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'User',

            required: function () {
                return this.role !== 'SYSTEM';
            },

            default: null
        },

        role: {
            type: String,
            enum: [
                'CUSTOMER',
                'SUPPORT',
                'MANAGER',
                'SHIPPER',
                'SYSTEM'
            ],
            required: true
        },

        action: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        resource: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        resourceId: {
            type: Schema.Types.ObjectId,
            default: null
        },

        oldData: {
            type: Schema.Types.Mixed,
            select: false,
            default: null
        },

        newData: {
            type: Schema.Types.Mixed,
            select: false,
            default: null
        },

        ipAddress: {
            type: String,
            trim: true,
            maxlength: 100,
            default: null
        },

        userAgent: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: null
        },

        requestId: {
            type: String,
            trim: true,
            maxlength: 255,
            default: null
        },

        description: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: null
        },

        status: {
            type: String,
            enum: [
                'SUCCESS',
                'FAILED'
            ],
            default: 'SUCCESS'
        }
    },
    {
        collection: 'audit_logs',

        timestamps: {
            createdAt: true,
            updatedAt: false
        },

        versionKey: false
    }
);

// ==========================================
// INDEXES
// ==========================================

auditLogSchema.index({
    userId: 1,
    createdAt: -1
});

auditLogSchema.index({
    resource: 1,
    resourceId: 1,
    createdAt: -1
});

auditLogSchema.index({
    action: 1,
    createdAt: -1
});

auditLogSchema.index({
    role: 1,
    createdAt: -1
});

auditLogSchema.index({
    createdAt: -1
});

auditLogSchema.index({
    requestId: 1
});

module.exports =
    mongoose.models.AuditLog ||
    mongoose.model(
        'AuditLog',
        auditLogSchema
    );
