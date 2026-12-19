
'use strict';

const mongoose = require('mongoose');

const {
    initializeApp,
    getApps,
    cert
} = require('firebase-admin/app');

const {
    getMessaging
} = require('firebase-admin/messaging');

const {
    Notification,
    DeviceToken,
    User
} = require('../models');

const {
    publishNotification,
    safePublish
} = require('../sockets/publisher');

const env = require('../config/env');

const {
    ROLES,
    ERROR_CODES,
    NOTIFICATION_TYPES,
    getNotificationChannel
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ForbiddenError
} = require('../errors');

const {
    createLogger
} = require('../utils/logger');

const settingService = require('./setting');

const logger = createLogger('notification-service');
const {
    enqueuePushNotification
} = require('../queues/notification');

async function enqueueNotificationPush(
    notification
) {

    if (
        !notification?._id ||
        !notification?.userId
    ) {
        return false;
    }

    try {

        await enqueuePushNotification(
            notification.userId,

            notification._id
        );

        return true;

    } catch (error) {

        logger.error(
            {
                err: error,

                notificationId:
                    String(notification._id)
            },
            'Failed to enqueue push notification'
        );

        return false;
    }
}

class NotificationService {

    constructor() {
        this.firebaseApp = null;
    }

    // ==========================
    // INITIALIZE FIREBASE
    // ==========================

    getFirebaseApp() {
        if (!env.FIREBASE_ENABLED) {
            return null;
        }

        if (this.firebaseApp) {
            return this.firebaseApp;
        }

        const appName = 'sales-notification';

        this.firebaseApp = getApps().find(
            app => app.name === appName
        );

        if (!this.firebaseApp) {
            this.firebaseApp = initializeApp(
                {
                    credential: cert({
                        projectId:
                            env.FIREBASE_PROJECT_ID,

                        clientEmail:
                            env.FIREBASE_CLIENT_EMAIL,

                        privateKey:
                            env.FIREBASE_PRIVATE_KEY
                                .replace(/\\n/g, '\n')
                    })
                },
                appName
            );
        }

        return this.firebaseApp;
    }

    // ==========================
    // HELPERS
    // ==========================

    assertAuthenticated(actor) {
        if (!actor?.id) {
            throw new ForbiddenError();
        }
    }

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError();
        }
    }

    // ==========================
    // CREATE NOTIFICATION
    // INTERNAL USE
    // ==========================

    async createNotification(
        userId,
        data,
        options = {}
    ) {
        const notification = new Notification({
            userId,

            title: data.title,

            content: data.content,

            type: data.type ||
                NOTIFICATION_TYPES.SYSTEM,

            referenceId:
                data.referenceId || null,

            image: data.image,

            deepLink: data.deepLink,

            isRead: false
        });

        if (!options.session) {

            await enqueueNotificationPush(
                notification
            );
        }
        await safePublish(
            logger,
            () => publishNotification(
                userId,
                notification
            )
        );
        return notification.toObject();
    }

    // ==========================
    // CREATE BULK NOTIFICATIONS
    // ==========================

    async sendBulkNotifications(data, actor) {
        this.assertManager(actor);

        if (![
            NOTIFICATION_TYPES.PROMOTION,
            NOTIFICATION_TYPES.SYSTEM
        ].includes(data.type)) {
            throw new BadRequestError(
                'Loại thông báo không hợp lệ'
            );
        }

        const userIds = [
            ...new Set(
                (data.userIds || []).map(String)
            )
        ];

        if (
            !userIds.length ||
            userIds.length > 500
        ) {
            throw new BadRequestError(
                'Mỗi lần chỉ được gửi tối đa 500 người dùng'
            );
        }

        const users = await User.find({
            _id: { $in: userIds },

            status: 'ACTIVE',

            deletedAt: null
        })
            .select('_id')
            .lean()
            .exec();

        if (!users.length) {
            return { createdCount: 0 };
        }

        const notifications =
            await mongoose.connection.transaction(
                async session => {
                    return Notification.insertMany(
                        users.map(user => ({
                            userId: user._id,

                            title: data.title,

                            content: data.content,

                            type: data.type,

                            isRead: false
                        })),
                        {
                            ordered: true,
                            session
                        }
                    );
                }
            );

        // Push delivery will be handled by a worker.
        return {
            createdCount: notifications.length,

            notificationIds: notifications.map(
                item => String(item._id)
            )
        };
    }

    // ==========================
    // GET MY NOTIFICATIONS
    // ==========================

    async getNotifications(query = {}, actor) {
        this.assertAuthenticated(actor);

        const page = query.page ?? 1;
        const limit = query.limit ?? 20;
        const skip = (page - 1) * limit;

        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100 ||
            skip > 10000
        ) {
            throw new BadRequestError(
                'Phân trang không hợp lệ'
            );
        }

        const filter = {
            userId: actor.id
        };

        if (typeof query.isRead === 'boolean') {
            filter.isRead = query.isRead;
        }

        const [items, total] = await Promise.all([
            Notification.find(filter)
                .sort({
                    createdAt: -1,
                    _id: -1
                })
                .skip(skip)
                .limit(limit)
                .lean()
                .exec(),

            Notification.countDocuments(filter)
        ]);

        return {
            items,

            pagination: {
                page,
                limit,
                total,

                totalPages: Math.ceil(total / limit)
            }
        };
    }

    // ==========================
    // GET UNREAD COUNT
    // ==========================

    async getUnreadCount(actor) {
        this.assertAuthenticated(actor);

        const unreadCount =
            await Notification.countDocuments({
                userId: actor.id,

                isRead: false
            });

        return { unreadCount };
    }

    // ==========================
    // MARK AS READ
    // ==========================

    async markAsRead(notificationId, actor) {
        this.assertAuthenticated(actor);

        const notification =
            await Notification.findOneAndUpdate(
                {
                    _id: notificationId,

                    userId: actor.id,

                    isRead: false
                },
                {
                    $set: {
                        isRead: true,

                        readAt: new Date()
                    }
                },
                {
                    new: true
                }
            )
                .lean()
                .exec();

        if (notification) {
            return notification;
        }

        const existing = await Notification.findOne({
            _id: notificationId,

            userId: actor.id
        })
            .lean()
            .exec();

        if (!existing) {
            throw new NotFoundError(
                'Không tìm thấy thông báo',
                ERROR_CODES.NOTIFICATION_NOT_FOUND
            );
        }

        return existing;
    }

    // ==========================
    // MARK ALL AS READ
    // ==========================

    async markAllAsRead(actor) {
        this.assertAuthenticated(actor);

        const result =
            await Notification.updateMany(
                {
                    userId: actor.id,

                    isRead: false
                },
                {
                    $set: {
                        isRead: true,

                        readAt: new Date()
                    }
                }
            );

        return {
            modifiedCount: result.modifiedCount
        };
    }

    // ==========================
    // DELETE NOTIFICATION
    // ==========================

    async deleteNotification(notificationId, actor) {
        this.assertAuthenticated(actor);

        const result = await Notification.deleteOne({
            _id: notificationId,

            userId: actor.id
        });

        if (!result.deletedCount) {
            throw new NotFoundError(
                'Không tìm thấy thông báo'
            );
        }

        return {
            deleted: true
        };
    }

    // ==========================
    // REGISTER DEVICE TOKEN
    // ==========================

    async registerDevice(data, actor) {
        this.assertAuthenticated(actor);

        if (data.appType !== actor.role) {
            throw new ForbiddenError(
                'Loại ứng dụng không phù hợp tài khoản'
            );
        }

        return mongoose.connection.transaction(
            async session => {
                // Remove previous token association.
                await DeviceToken.deleteMany(
                    {
                        token: data.token,

                        $or: [
                            {
                                userId: {
                                    $ne: actor.id
                                }
                            },
                            {
                                deviceId: {
                                    $ne: data.deviceId
                                }
                            },
                            {
                                appType: {
                                    $ne: data.appType
                                }
                            }
                        ]
                    },
                    { session }
                );

                const device =
                    await DeviceToken.findOneAndUpdate(
                        {
                            userId: actor.id,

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
                            upsert: true,

                            new: true,

                            runValidators: true,

                            session
                        }
                    )
                        .select(
                            '_id deviceId platform appType isActive'
                        )
                        .lean()
                        .exec();

                return device;
            }
        );
    }

    // ==========================
    // UNREGISTER DEVICE
    // ==========================

    async unregisterDevice(data, actor) {
        this.assertAuthenticated(actor);

        await DeviceToken.updateOne(
            {
                userId: actor.id,

                deviceId: data.deviceId,

                appType: data.appType
            },
            {
                $set: {
                    isActive: false
                }
            }
        );

        return {
            unregistered: true
        };
    }

    // ==========================
    // SEND FIREBASE PUSH
    // INTERNAL / WORKER USE
    // ==========================

    async sendPushNotification(userId, data) {
        const pushEnabled =
            await settingService.getValue(
                'notification.pushEnabled'
            );

        if (!pushEnabled) {
            return {
                skipped: true,

                reason: 'PUSH_DISABLED'
            };
        }

        const firebaseApp = this.getFirebaseApp();

        if (!firebaseApp) {
            return {
                skipped: true,

                reason: 'FIREBASE_DISABLED'
            };
        }

        const activeUser = await User.exists({
            _id: userId,

            status: 'ACTIVE',

            deletedAt: null
        });

        if (!activeUser) {
            return {
                skipped: true,

                reason: 'USER_INACTIVE'
            };
        }

        const devices = await DeviceToken.find({
            userId,

            isActive: true
        })
            .select('+token')
            .sort({ lastActiveAt: -1 })
            .limit(500)
            .lean()
            .exec();

        const tokens = [
            ...new Set(
                devices
                    .map(device => device.token)
                    .filter(Boolean)
            )
        ];

        if (!tokens.length) {
            return {
                successCount: 0,

                failureCount: 0
            };
        }

        const payload = {
            tokens,

            notification: {
                title: String(data.title),

                body: String(data.content)
            },

            data: {
                type: String(
                    data.type || 'SYSTEM'
                ),

                referenceId: String(
                    data.referenceId || ''
                ),

                deepLink: String(
                    data.deepLink || ''
                )
            },

            android: {
                priority: 'high',

                notification: {
                    channelId:
                        getNotificationChannel(
                            data.type || 'SYSTEM'
                        ) || 'sales_notifications',

                    sound: 'default'
                }
            },

            apns: {
                payload: {
                    aps: {
                        sound: 'default'
                    }
                }
            }
        };

        const result = await getMessaging(
            firebaseApp
        ).sendEachForMulticast(payload);

        const invalidTokens = [];

        result.responses.forEach(
            (response, index) => {
                if (response.success) {
                    return;
                }

                const code = response.error?.code;

                if ([
                    'messaging/registration-token-not-registered',

                    'messaging/invalid-registration-token'
                ].includes(code)) {
                    invalidTokens.push(tokens[index]);
                }
            }
        );

        if (invalidTokens.length) {
            await DeviceToken.updateMany(
                {
                    userId,

                    token: {
                        $in: invalidTokens
                    }
                },
                {
                    $set: {
                        isActive: false
                    }
                }
            );
        }

        logger.info(
            {
                userId: String(userId),

                successCount: result.successCount,

                failureCount: result.failureCount
            },
            'Firebase push processed'
        );

        return {
            successCount: result.successCount,

            failureCount: result.failureCount,

            invalidTokenCount: invalidTokens.length
        };
    }
}

module.exports = new NotificationService();
