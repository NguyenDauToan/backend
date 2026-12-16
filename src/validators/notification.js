'use strict';

const { z } = require('zod');

const {
    objectIdSchema,
    paginationSchema,
    booleanQuerySchema
} = require('./common');

const registerDeviceSchema = z.object({
    token: z.string()
        .min(10)
        .max(4096),

    deviceId: z.string()
        .min(1)
        .max(200),

    deviceName: z.string()
        .max(200)
        .optional(),

    platform: z.enum([
        'ANDROID',
        'IOS',
        'WEB'
    ]),

    appType: z.enum([
        'CUSTOMER',
        'MANAGER',
        'SUPPORT'
    ]),

    appVersion: z.string()
        .max(50)
        .optional()
}).strict();

const unregisterDeviceSchema = z.object({
    deviceId: z.string()
        .min(1)
        .max(200),

    appType: z.enum([
        'CUSTOMER',
        'MANAGER',
        'SUPPORT'
    ])
}).strict();

const notificationQuerySchema = paginationSchema.extend({
    isRead: booleanQuerySchema.optional()
}).strict();

const sendNotificationSchema = z.object({
    userIds: z.array(
        objectIdSchema
    ).min(1).max(500),

    title: z.string()
        .trim()
        .min(1)
        .max(150),

    content: z.string()
        .trim()
        .min(1)
        .max(1000),

    type: z.enum([
        'PROMOTION',
        'SYSTEM'
    ]).default('SYSTEM')
}).strict();

module.exports = {
    registerDeviceSchema,
    unregisterDeviceSchema,
    notificationQuerySchema,
    sendNotificationSchema
};