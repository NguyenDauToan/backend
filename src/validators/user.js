'use strict';

const { z } = require('zod');

const {
    emailSchema,
    phoneSchema,
    passwordSchema,
    imageSchema,
    paginationSchema,
    nonEmptyPatch
} = require('./common');

const {
    ROLES,
    USER_STATUS
} = require('../constants');

const updateProfileSchema = nonEmptyPatch(
    z.object({
        fullName: z.string()
            .trim()
            .min(2)
            .max(100),

        avatar: imageSchema.nullable(),

        gender: z.enum([
            'MALE',
            'FEMALE',
            'OTHER'
        ]),

        dateOfBirth: z.string()
            .date()
            .refine(
                value => new Date(value) <= new Date(),
                'Ngày sinh không hợp lệ'
            )
    }).strict()
);

const createStaffSchema = z.object({
    fullName: z.string()
        .trim()
        .min(2)
        .max(100),

    email: emailSchema,

    phone: phoneSchema.optional(),

    password: passwordSchema,

    role: z.enum([
        ROLES.SUPPORT,
        ROLES.MANAGER
    ])
}).strict();

const updateUserStatusSchema = z.object({
    status: z.enum(
        Object.values(USER_STATUS)
    )
}).strict();

const userListQuerySchema = paginationSchema.extend({
    search: z.string()
        .trim()
        .max(100)
        .optional(),

    role: z.enum(
        Object.values(ROLES)
    ).optional(),

    status: z.enum(
        Object.values(USER_STATUS)
    ).optional(),

    sortBy: z.enum([
        'createdAt',
        'fullName',
        'lastLoginAt'
    ]).default('createdAt')
}).strict();

module.exports = {
    updateProfileSchema,
    createStaffSchema,
    updateUserStatusSchema,
    userListQuerySchema
};