'use strict';

const { z } = require('zod');

const {
    emailSchema,
    phoneSchema,
    passwordSchema
} = require('./common');

const deviceSchema = z.object({
    deviceId: z.string()
        .trim()
        .min(1)
        .max(200),

    deviceName: z.string()
        .trim()
        .max(200)
        .optional()
}).strict();

const registerSchema = z.object({
    fullName: z.string()
        .trim()
        .min(2)
        .max(100),

    email: emailSchema,

    phone: phoneSchema.optional(),

    password: passwordSchema
}).strict();

const loginSchema = z.object({
    email: emailSchema,

    password: z.string()
        .min(1)
        .max(128),

    device: deviceSchema.optional()
}).strict();

const refreshTokenSchema = z.object({
    refreshToken: z.string()
        .regex(
            /^[A-Za-z0-9_-]{86}$/,
            'Refresh Token không hợp lệ'
        )
}).strict();

const logoutSchema = refreshTokenSchema;

const changePasswordSchema = z.object({
    currentPassword: z.string()
        .min(1)
        .max(128),

    newPassword: passwordSchema
}).strict().refine(
    data => data.currentPassword !== data.newPassword,
    {
        path: ['newPassword'],
        message: 'Mật khẩu mới phải khác mật khẩu cũ'
    }
);

const googleLoginSchema = z.object({
    idToken: z.string()
        .trim()
        .min(100)
        .max(8192),

    device: z.object({
        deviceId: z.string()
            .trim()
            .min(1)
            .max(200),

        deviceName: z.string()
            .trim()
            .max(200)
            .optional()
    }).strict().optional()
}).strict();

module.exports = {
    registerSchema,
    loginSchema,
    refreshTokenSchema,
    logoutSchema,
    changePasswordSchema,
    googleLoginSchema
};