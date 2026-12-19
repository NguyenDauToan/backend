
'use strict';

const { z } = require('zod');

const {
    emailSchema,
    phoneSchema,
    passwordSchema
} = require('./common');

// ==========================================
// CLIENT TYPE
// ==========================================

const clientTypeSchema = z.enum([
    'WEB',
    'MOBILE'
]);

// ==========================================
// DEVICE
// ==========================================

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

// ==========================================
// REGISTER CUSTOMER
// ==========================================

const registerSchema = z.object({

    fullName: z.string()
        .trim()
        .min(2)
        .max(100),

    email: emailSchema,

    phone: phoneSchema.optional(),

    password: passwordSchema,

    clientType: z.literal('MOBILE')
        .default('MOBILE'),

    device: deviceSchema.optional()

}).strict();

// ==========================================
// LOGIN
// ==========================================

const loginSchema = z.object({

    email: emailSchema,

    password: z.string()
        .min(1)
        .max(128),

    clientType: clientTypeSchema,

    device: deviceSchema.optional()

}).strict();

// ==========================================
// REFRESH TOKEN
// ==========================================

const rawRefreshTokenSchema = z.string()
    .regex(
        /^[A-Za-z0-9_-]{86}$/,
        'Refresh Token không hợp lệ'
    );

const refreshTokenSchema = z.object({

    refreshToken: rawRefreshTokenSchema,

    clientType: clientTypeSchema

}).strict();

// ==========================================
// LOGOUT
// ==========================================

const logoutSchema = z.object({

    refreshToken: rawRefreshTokenSchema

}).strict();

// ==========================================
// CHANGE PASSWORD
// ==========================================

const changePasswordSchema = z.object({

    currentPassword: z.string()
        .min(1)
        .max(128),

    newPassword: passwordSchema

}).strict().refine(

    data =>
        data.currentPassword !== data.newPassword,

    {
        path: ['newPassword'],
        message: 'Mật khẩu mới phải khác mật khẩu cũ'
    }
);

// ==========================================
// GOOGLE LOGIN
// ==========================================

const googleLoginSchema = z.object({

    idToken: z.string()
        .trim()
        .min(100)
        .max(8192),

    clientType: z.literal('MOBILE')
        .default('MOBILE'),

    device: deviceSchema.optional()

}).strict();

// ==========================================
// EXPORTS
// ==========================================

module.exports = {

    clientTypeSchema,

    deviceSchema,

    registerSchema,

    loginSchema,

    refreshTokenSchema,

    logoutSchema,

    changePasswordSchema,

    googleLoginSchema
};
