
'use strict';

const mongoose = require('mongoose');

const { z } = require('zod');

const {
    Setting,
    AuditLog
} = require('../models');

const {
    ROLES,
    CACHE_KEYS
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ForbiddenError
} = require('../errors');

const {
    getCacheClient
} = require('../database/redis/clients');

const {
    createLogger
} = require('../utils/logger');

const logger = createLogger('setting-service');

const CACHE_TTL = 600;

// ==========================
// ALLOWED SETTING DEFINITIONS
// ==========================

const SETTING_DEFINITIONS = Object.freeze({

    'general.storeName': {
        group: 'GENERAL',

        isPublic: true,

        description: 'Tên thương hiệu',

        defaultValue: 'Sales Store',

        schema: z.string()
            .trim()
            .min(1)
            .max(150)
    },

    'general.hotline': {
        group: 'GENERAL',

        isPublic: true,

        description: 'Hotline hỗ trợ',

        defaultValue: '',

        schema: z.string()
            .trim()
            .max(30)
    },

    'general.supportEmail': {
        group: 'GENERAL',

        isPublic: true,

        description: 'Email hỗ trợ khách hàng',

        defaultValue: '',

        schema: z.union([
            z.string().email().max(254),

            z.literal('')
        ])
    },

    'general.currency': {
        group: 'GENERAL',

        isPublic: true,

        description: 'Đơn vị tiền tệ',

        defaultValue: 'VND',

        schema: z.literal('VND')
    },

    'delivery.policy': {
        group: 'DELIVERY',

        isPublic: true,

        description: 'Chính sách phí giao hàng',

        defaultValue: {
            baseFee: 15000,

            includedKm: 2,

            pricePerKm: 5000,

            maxDistanceKm: 30,

            estimatedSpeedKmh: 25,

            preparationMinutes: 15
        },

        schema: z.object({
            baseFee: z.number()
                .int()
                .min(0)
                .max(1000000),

            includedKm: z.number()
                .min(0)
                .max(30),

            pricePerKm: z.number()
                .int()
                .min(0)
                .max(100000),

            maxDistanceKm: z.number()
                .positive()
                .max(30),

            estimatedSpeedKmh: z.number()
                .positive()
                .max(100),

            preparationMinutes: z.number()
                .int()
                .min(0)
                .max(1440)

        }).strict().refine(
            value =>
                value.includedKm <=
                value.maxDistanceKm,
            {
                message:
                    'Khoảng cách bao gồm không được vượt quá phạm vi giao hàng'
            }
        )
    },

    'order.pendingTimeoutMinutes': {
        group: 'ORDER',

        isPublic: false,

        description:
            'Thời gian chờ trước khi tự hủy đơn',

        defaultValue: 30,

        schema: z.number()
            .int()
            .min(5)
            .max(1440)
    },

    'payment.bankTransfer': {
        group: 'PAYMENT',

        isPublic: true,

        description:
            'Thông tin tài khoản nhận thanh toán',

        defaultValue: {
            bankName: '',

            accountNumber: '',

            accountName: ''
        },

        schema: z.object({
            bankName: z.string()
                .trim()
                .max(100),

            accountNumber: z.string()
                .regex(/^\d{0,30}$/),

            accountName: z.string()
                .trim()
                .max(150)

        }).strict().refine(
            value => {
                const fields = [
                    value.bankName,
                    value.accountNumber,
                    value.accountName
                ];

                return fields.every(Boolean) ||
                    fields.every(field => !field);
            },
            {
                message:
                    'Phải nhập đầy đủ thông tin tài khoản ngân hàng'
            }
        )
    },

    'app.maintenanceMode': {
        group: 'APP',

        isPublic: true,

        description:
            'Chế độ bảo trì ứng dụng',

        defaultValue: false,

        schema: z.boolean()
    },

    'app.maintenanceMessage': {
        group: 'APP',

        isPublic: true,

        description:
            'Nội dung thông báo bảo trì',

        defaultValue:
            'Hệ thống đang bảo trì. Vui lòng quay lại sau.',

        schema: z.string()
            .trim()
            .min(1)
            .max(500)
    },

    'app.minimumVersion': {
        group: 'APP',

        isPublic: true,

        description:
            'Phiên bản ứng dụng tối thiểu',

        defaultValue: {
            android: '1.0.0',

            ios: '1.0.0'
        },

        schema: z.object({
            android: z.string()
                .regex(/^\d+\.\d+\.\d+$/),

            ios: z.string()
                .regex(/^\d+\.\d+\.\d+$/)

        }).strict()
    },

    'notification.pushEnabled': {
        group: 'NOTIFICATION',

        isPublic: false,

        description:
            'Bật hoặc tắt gửi push notification',

        defaultValue: true,

        schema: z.boolean()
    }
});

class SettingService {

    // ==========================
    // HELPERS
    // ==========================

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền quản lý cấu hình'
            );
        }
    }

    getDefinition(key) {
        if (!Object.hasOwn(
            SETTING_DEFINITIONS,
            key
        )) {
            throw new NotFoundError(
                'Không tìm thấy cấu hình hệ thống'
            );
        }

        return SETTING_DEFINITIONS[key];
    }

    validateValue(key, value) {
        const definition =
            this.getDefinition(key);

        const result =
            definition.schema.safeParse(value);

        if (!result.success) {
            throw new BadRequestError(
                result.error.issues
                    .map(issue => issue.message)
                    .join('; ')
            );
        }

        return result.data;
    }

    // ==========================
    // INVALIDATE CACHE
    // ==========================

    async invalidateCache() {
        try {
            const redis = getCacheClient();

            if (redis?.status === 'ready') {
                await redis.del(
                    CACHE_KEYS.publicSettings()
                );
            }

        } catch {
            logger.warn(
                'Setting cache invalidation failed'
            );
        }
    }

    // ==========================
    // GET INTERNAL SETTING
    // ==========================

    async getValue(key, options = {}) {
        const definition =
            this.getDefinition(key);

        const setting = await Setting.findOne({
            key
        })
            .select('value')
            .session(options.session || null)
            .lean()
            .exec();

        if (!setting) {
            return structuredClone(
                definition.defaultValue
            );
        }

        return this.validateValue(
            key,
            setting.value
        );
    }

    // ==========================
    // GET PUBLIC SETTINGS
    // ==========================

    async getPublicSettings() {
        const cacheKey =
            CACHE_KEYS.publicSettings();

        try {
            const redis = getCacheClient();

            if (redis?.status === 'ready') {
                const cached = await redis.get(
                    cacheKey
                );

                if (cached) {
                    return JSON.parse(cached);
                }
            }

        } catch {
            // Continue with MongoDB.
        }

        const publicKeys = Object.entries(
            SETTING_DEFINITIONS
        )
            .filter(
                ([, definition]) =>
                    definition.isPublic
            )
            .map(([key]) => key);

        const settings = await Setting.find({
            key: {
                $in: publicKeys
            },

            isPublic: true
        })
            .select('key value')
            .lean()
            .exec();

        const settingsMap = new Map(
            settings.map(item => [
                item.key,
                item.value
            ])
        );

        const result = {};

        for (const key of publicKeys) {
            const definition =
                SETTING_DEFINITIONS[key];

            result[key] = settingsMap.has(key)
                ? this.validateValue(
                    key,
                    settingsMap.get(key)
                )
                : structuredClone(
                    definition.defaultValue
                );
        }

        try {
            const redis = getCacheClient();

            if (redis?.status === 'ready') {
                await redis.set(
                    cacheKey,

                    JSON.stringify(result),

                    'EX',

                    CACHE_TTL
                );
            }

        } catch {
            // Cache is optional.
        }

        return result;
    }

    // ==========================
    // GET ALL ADMIN SETTINGS
    // ==========================

    async getSettings(query = {}, actor) {
        this.assertManager(actor);

        const keys = Object.entries(
            SETTING_DEFINITIONS
        )
            .filter(([, definition]) => {
                return !query.group ||
                    definition.group === query.group;
            })
            .map(([key]) => key);

        const settings = await Setting.find({
            key: {
                $in: keys
            }
        })
            .lean()
            .exec();

        const settingsMap = new Map(
            settings.map(item => [
                item.key,
                item
            ])
        );

        return keys.map(key => {
            const definition =
                SETTING_DEFINITIONS[key];

            const stored =
                settingsMap.get(key);

            return {
                key,

                value: stored
                    ? stored.value
                    : structuredClone(
                        definition.defaultValue
                    ),

                group: definition.group,

                description:
                    definition.description,

                isPublic:
                    definition.isPublic,

                updatedAt:
                    stored?.updatedAt || null
            };
        });
    }

    // ==========================
    // UPDATE SINGLE SETTING
    // ==========================

    async updateSetting(key, value, actor) {
        this.assertManager(actor);

        const [result] =
            await this.updateSettings(
                [{ key, value }],
                actor
            );

        return result;
    }

    // ==========================
    // UPDATE MULTIPLE SETTINGS
    // ==========================

    async updateSettings(items, actor) {
        this.assertManager(actor);

        if (
            !Array.isArray(items) ||
            !items.length ||
            items.length > 20
        ) {
            throw new BadRequestError(
                'Danh sách cấu hình không hợp lệ'
            );
        }

        const keys = items.map(
            item => item.key
        );

        if (
            new Set(keys).size !== keys.length
        ) {
            throw new BadRequestError(
                'Danh sách chứa cấu hình trùng lặp'
            );
        }

        const validated = items.map(item => ({
            key: item.key,

            value: this.validateValue(
                item.key,
                item.value
            ),

            definition:
                this.getDefinition(item.key)
        }));

        // Consistent lock order.
        validated.sort(
            (a, b) => a.key.localeCompare(b.key)
        );

        const results =
            await mongoose.connection.transaction(
                async session => {
                    const updatedSettings = [];

                    for (const item of validated) {
                        const previous =
                            await Setting.findOne({
                                key: item.key
                            })
                                .session(session)
                                .lean()
                                .exec();

                        const setting =
                            await Setting.findOneAndUpdate(
                                {
                                    key: item.key
                                },
                                {
                                    $set: {
                                        value: item.value,

                                        group:
                                            item.definition.group,

                                        description:
                                            item.definition.description,

                                        isPublic:
                                            item.definition.isPublic,

                                        updatedBy: actor.id
                                    }
                                },
                                {
                                    upsert: true,

                                    new: true,

                                    runValidators: true,

                                    session
                                }
                            )
                                .lean()
                                .exec();

                        await AuditLog.create([
                            {
                                userId: actor.id,

                                role: actor.role,

                                action: 'SETTING_UPDATE',

                                resource: 'Setting',

                                resourceId: setting._id,

                                oldData: {
                                    key: item.key,

                                    value: previous
                                        ? previous.value
                                        : item.definition
                                            .defaultValue
                                },

                                newData: {
                                    key: item.key,

                                    value: item.value
                                },

                                status: 'SUCCESS'
                            }
                        ], { session });

                        updatedSettings.push({
                            key: setting.key,

                            value: setting.value,

                            group: setting.group,

                            isPublic: setting.isPublic,

                            updatedAt: setting.updatedAt
                        });
                    }

                    return updatedSettings;
                }
            );

        // Invalidate only after successful commit.
        await this.invalidateCache();

        return results;
    }

    // ==========================
    // RESET SETTING
    // ==========================

    async resetSetting(key, actor) {
        this.assertManager(actor);

        const definition =
            this.getDefinition(key);

        return this.updateSetting(
            key,

            structuredClone(
                definition.defaultValue
            ),

            actor
        );
    }

    // ==========================
    // INITIALIZE DEFAULT SETTINGS
    // INTERNAL / SEED USE
    // ==========================

    async initializeDefaults() {
        const operations = Object.entries(
            SETTING_DEFINITIONS
        ).map(([key, definition]) => ({
            updateOne: {
                filter: { key },

                update: {
                    $setOnInsert: {
                        key,

                        value:
                            definition.defaultValue,

                        group:
                            definition.group,

                        description:
                            definition.description,

                        isPublic:
                            definition.isPublic
                    }
                },

                upsert: true
            }
        }));

        const result = await Setting.bulkWrite(
            operations,
            {
                ordered: true
            }
        );

        await this.invalidateCache();

        return {
            insertedCount: result.upsertedCount,

            totalDefinitions:
                operations.length
        };
    }
}

module.exports = new SettingService();
