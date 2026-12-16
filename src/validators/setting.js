
'use strict';

const { z } = require('zod');

// ==========================
// SETTING KEY
// ==========================

const settingKeySchema = z.string()
    .trim()
    .min(1)
    .max(100)
    .regex(
        /^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/
    );

// ==========================
// SETTING PARAMS
// ==========================

const settingParamsSchema = z.object({
    key: settingKeySchema
}).strict();

// ==========================
// SETTING VALUE
// ==========================

const settingValueSchema = z.unknown()
    .refine(
        value => value !== undefined,

        'Giá trị cấu hình là bắt buộc'
    );

// ==========================
// UPDATE SETTING
// ==========================

const updateSettingSchema = z.object({
    value: settingValueSchema
}).strict();

// ==========================
// UPDATE MULTIPLE SETTINGS
// ==========================

const updateSettingsSchema = z.object({
    items: z.array(
        z.object({
            key: settingKeySchema,

            value: settingValueSchema
        }).strict()
    )
        .min(1)
        .max(20)
}).strict().superRefine((data, ctx) => {
    const keys = new Set();

    data.items.forEach((item, index) => {
        if (keys.has(item.key)) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,

                path: ['items', index, 'key'],

                message: 'Setting key bị trùng'
            });
        }

        keys.add(item.key);
    });
});

// ==========================
// SETTINGS QUERY
// ==========================

const settingQuerySchema = z.object({
    group: z.enum([
        'GENERAL',
        'ORDER',
        'PAYMENT',
        'DELIVERY',
        'NOTIFICATION',
        'APP',
        'SYSTEM'
    ]).optional()
}).strict();

module.exports = {
    settingParamsSchema,
    updateSettingSchema,
    updateSettingsSchema,
    settingQuerySchema
};
