
'use strict';

const controller = require('../controllers/notification');

const validator = require('../validators/notification');

const {
    idParamsSchema
} = require('../validators/common');

const {
    authenticate,
    managerOnly,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function notificationRoutes(app) {

    // =====================================
    // NOTIFICATION ROUTES
    // =====================================

    // Danh sach thong bao
    app.get('/notifications', {
        preHandler: [
            authenticate,
            requirePermission(
                PERMISSIONS.NOTIFICATION_READ
            ),
            validate({
                query: validator.notificationQuerySchema
            })
        ]
    }, controller.getNotifications);

    // Dem thong bao chua doc
    app.get('/notifications/unread-count', {
        preHandler: [
            authenticate,
            requirePermission(
                PERMISSIONS.NOTIFICATION_READ
            )
        ]
    }, controller.getUnreadCount);

    // Danh dau tat ca da doc
    app.patch('/notifications/read-all', {
        preHandler: [
            authenticate,
            requirePermission(
                PERMISSIONS.NOTIFICATION_UPDATE
            )
        ]
    }, controller.markAllAsRead);

    // Danh dau mot thong bao da doc
    app.patch('/notifications/:id/read', {
        preHandler: [
            authenticate,
            requirePermission(
                PERMISSIONS.NOTIFICATION_UPDATE
            ),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.markAsRead);

    // Xoa thong bao
    app.delete('/notifications/:id', {
        preHandler: [
            authenticate,
            requirePermission(
                PERMISSIONS.NOTIFICATION_UPDATE
            ),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.deleteNotification);


    // =====================================
    // DEVICE TOKEN ROUTES
    // =====================================

    // Dang ky thiet bi nhan push notification
    app.post('/devices/register', {
        config: {
            rateLimit: {
                max: 20,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            requirePermission(
                PERMISSIONS.NOTIFICATION_UPDATE
            ),
            validate({
                body: validator.registerDeviceSchema
            })
        ]
    }, controller.registerDevice);

    // Huy dang ky thiet bi
    app.post('/devices/unregister', {
        preHandler: [
            authenticate,
            requirePermission(
                PERMISSIONS.NOTIFICATION_UPDATE
            ),
            validate({
                body: validator.unregisterDeviceSchema
            })
        ]
    }, controller.unregisterDevice);


    // =====================================
    // MANAGER NOTIFICATION ROUTES
    // =====================================

    // Gui thong bao hang loat
    app.post('/admin/notifications/send', {
        config: {
            rateLimit: {
                max: 5,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(
                PERMISSIONS.NOTIFICATION_SEND
            ),
            validate({
                body: validator.sendNotificationSchema
            })
        ]
    }, controller.sendBulkNotifications);

}

module.exports = notificationRoutes;
