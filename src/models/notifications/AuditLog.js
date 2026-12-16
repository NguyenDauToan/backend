const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        },

        role: {
            type: String,
            enum: [
                'CUSTOMER',
                'SUPPORT',
                'MANAGER',
                'SYSTEM'
            ],
            required: true
        },

        action: {
            type: String,
            required: true
        },

        resource: {
            type: String,
            required: true
        },

        resourceId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        oldData: {
            type: mongoose.Schema.Types.Mixed,
            default: null,
            select: false
        },

        newData: {
            type: mongoose.Schema.Types.Mixed,
            default: null,
            select: false
        },

        ipAddress: String,

        userAgent: String,

        requestId: String,

        description: String,

        status: {
            type: String,
            enum: ['SUCCESS', 'FAILED'],
            default: 'SUCCESS'
        }
    },
    {
        timestamps: {
            createdAt: true,
            updatedAt: false
        },
        collection: 'audit_logs',
        versionKey: false
    }
);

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
    createdAt: -1
});

module.exports = mongoose.model(
    'AuditLog',
    auditLogSchema
);