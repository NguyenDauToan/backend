const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
    {
        conversationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Conversation',
            required: true
        },

        senderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        clientMessageId: {
            type: String,
            required: true
        },

        type: {
            type: String,
            enum: [
                'TEXT',
                'IMAGE',
                'FILE',
                'SYSTEM'
            ],
            default: 'TEXT'
        },

        content: {
            type: String,
            default: '',
            maxlength: 5000
        },

        attachments: [{
            url: {
                type: String,
                required: true
            },

            fileName: String,

            mimeType: String,

            fileSize: {
                type: Number,
                min: 0
            }
        }],

        replyTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Message',
            default: null
        },

        status: {
            type: String,
            enum: [
                'SENT',
                'DELIVERED',
                'READ'
            ],
            default: 'SENT'
        },

        readAt: Date,

        editedAt: Date,

        deletedAt: Date
    },
    {
        timestamps: true,
        collection: 'messages',
        versionKey: false
    }
);

messageSchema.index({
    conversationId: 1,
    createdAt: -1,
    _id: -1
});

messageSchema.index(
    {
        conversationId: 1,
        senderId: 1,
        clientMessageId: 1
    },
    { unique: true }
);

module.exports = mongoose.model(
    'Message',
    messageSchema
);