'use strict';

const BaseRepository = require('./base');

const {
    Notification,
    DeviceToken,
    Setting,
    AuditLog
} = require('../models');

class NotificationRepository
    extends BaseRepository {

    constructor() {
        super(Notification);

        this.settings =
            new BaseRepository(Setting);

        this.auditLogs =
            new BaseRepository(AuditLog);
    }

    // ==========================
    // NOTIFICATIONS
    // ==========================

    async createNotification(
        data,
        options = {}
    ) {
        return this.create(
            {
                userId: data.userId,

                title: data.title,

                content: data.content,

                type: data.type,

                referenceId: data.referenceId,

                image: data.image,

                deepLink: data.deepLink,

                isRead: false
            },
            options
        );
    }

    async createBulkNotifications(
        notifications,
        options = {}
    ) {
        if (
            !Array.isArray(notifications) ||
            notifications.length === 0 ||
            notifications.length > 500
        ) {
            throw new RangeError(
                'Notification batch must contain ' +
                'between 1 and 500 items'
            );
        }

        const documents = notifications.map(
            item => ({
                userId: item.userId,

                title: item.title,

                content: item.content,

                type: item.type,

                referenceId: item.referenceId,

                image: item.image,

                deepLink: item.deepLink,

                isRead: false
            })
        );

        return Notification.insertMany(
            documents,
            {
                ordered: true,

                session: options.session
            }
        );
    }

    async findUserNotifications(
        userId,
        query = {},
        options = {}
    ) {
        const filter = {
            userId
        };

        if (
            typeof query.isRead === 'boolean'
        ) {
            filter.isRead = query.isRead;
        }

        if (query.type) {
            filter.type = query.type;
        }

        return this.paginate(
            filter,
            {
                ...options,

                page: query.page ?? 1,

                limit: query.limit ?? 20,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    async countUnread(
        userId,
        options = {}
    ) {
        return this.count(
            {
                userId,

                isRead: false
            },
            options
        );
    }

    async markAsRead(
        notificationId,
        userId,
        options = {}
    ) {
        return this.updateOne(
            {
                _id: notificationId,

                userId,

                isRead: false
            },
            {
                $set: {
                    isRead: true,

                    readAt: new Date()
                }
            },
            options
        );
    }

    async markAllAsRead(
        userId,
        options = {}
    ) {
        return this.updateMany(
            {
                userId,

                isRead: false
            },
            {
                $set: {
                    isRead: true,

                    readAt: new Date()
                }
            },
            options
        );
    }

    async deleteNotification(
        notificationId,
        userId,
        options = {}
    ) {
        return this.deleteOne(
            {
                _id: notificationId,

                userId
            },
            options
        );
    }

    // ==========================
    // DEVICE TOKENS
    // ==========================

    async registerDeviceToken(
        data,
        options = {}
    ) {
        if (!options.session) {
            throw new Error(
                'Device registration requires ' +
                'a database transaction'
            );
        }

        // Xoa lien ket token cu neu token
        // da thuoc ve mot ban ghi thiet bi khac.

        await DeviceToken.deleteMany(
            {
                token: data.token,

                $nor: [
                    {
                        userId: data.userId,

                        deviceId: data.deviceId,

                        appType: data.appType
                    }
                ]
            },
            {
                session: options.session
            }
        ).exec();

        return DeviceToken.findOneAndUpdate(
            {
                userId: data.userId,

                deviceId: data.deviceId,

                appType: data.appType
            },
            {
                $set: {
                    token: data.token,

                    deviceName: data.deviceName,

                    platform: data.platform,

                    appVersion: data.appVersion,

                    isActive: true,

                    lastActiveAt: new Date()
                }
            },
            {
                new: true,

                upsert: true,

                runValidators: true,

                setDefaultsOnInsert: true,

                session: options.session
            }
        )
            .select(
                '_id userId deviceId platform ' +
                'appType isActive lastActiveAt'
            )
            .lean()
            .exec();
    }

    async findActiveDeviceTokens(
        userId,
        appType,
        options = {}
    ) {
        const filter = {
            userId,

            isActive: true
        };

        if (appType) {
            filter.appType = appType;
        }

        return DeviceToken.find(filter)
            .select('+token')
            .sort({
                lastActiveAt: -1
            })
            .limit(100)
            .session(options.session || null)
            .lean()
            .exec();
    }

    async deactivateDevice(
        userId,
        deviceId,
        appType,
        options = {}
    ) {
        return DeviceToken.updateOne(
            {
                userId,

                deviceId,

                appType
            },
            {
                $set: {
                    isActive: false
                }
            },
            {
                session: options.session
            }
        ).exec();
    }

    async deactivateInvalidTokens(
        tokens,
        options = {}
    ) {
        if (
            !Array.isArray(tokens) ||
            tokens.length === 0 ||
            tokens.length > 500
        ) {
            throw new RangeError(
                'Invalid device token batch'
            );
        }

        return DeviceToken.updateMany(
            {
                token: {
                    $in: tokens
                }
            },
            {
                $set: {
                    isActive: false
                }
            },
            {
                session: options.session
            }
        ).exec();
    }

    // ==========================
    // SETTINGS
    // ==========================

    async findSetting(
        key,
        options = {}
    ) {
        return this.settings.findOne(
            { key },
            options
        );
    }

    async findPublicSettings(
        options = {}
    ) {
        return this.settings.findMany(
            {
                isPublic: true
            },
            {
                ...options,

                limit: options.limit ?? 100,

                select: 'key value group'
            }
        );
    }

    async findSettingsByGroup(
        group,
        options = {}
    ) {
        return this.settings.findMany(
            { group },
            {
                ...options,

                limit: options.limit ?? 100,

                sort: {
                    key: 1
                }
            }
        );
    }

    async upsertSetting(
        key,
        data,
        options = {}
    ) {
        return Setting.findOneAndUpdate(
            { key },
            {
                $set: {
                    value: data.value,

                    group: data.group,

                    description: data.description,

                    isPublic:
                        data.isPublic === true,

                    updatedBy: data.updatedBy
                },

                $setOnInsert: {
                    key
                }
            },
            {
                new: true,

                upsert: true,

                runValidators: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    // ==========================
    // AUDIT LOGS
    // ==========================

    async createAuditLog(
        data,
        options = {}
    ) {
        return this.auditLogs.create(
            {
                userId: data.userId,

                role: data.role,

                action: data.action,

                resource: data.resource,

                resourceId: data.resourceId,

                oldData: data.oldData,

                newData: data.newData,

                ipAddress: data.ipAddress,

                userAgent: data.userAgent,

                requestId: data.requestId,

                description: data.description,

                status: data.status
            },
            options
        );
    }

    async findAuditLogs(
        query = {},
        options = {}
    ) {
        const filter = {};

        for (const field of [
            'userId',
            'role',
            'action',
            'resource',
            'resourceId',
            'status'
        ]) {
            if (query[field] !== undefined) {
                filter[field] = query[field];
            }
        }

        if (query.fromDate || query.toDate) {
            filter.createdAt = {};

            if (query.fromDate) {
                filter.createdAt.$gte =
                    new Date(query.fromDate);
            }

            if (query.toDate) {
                filter.createdAt.$lte =
                    new Date(query.toDate);
            }
        }

        return this.auditLogs.paginate(
            filter,
            {
                ...options,

                page: query.page ?? 1,

                limit: query.limit ?? 20,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }
}

module.exports =
    new NotificationRepository();