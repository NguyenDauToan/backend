
'use strict';

const notificationService = require(
    '../services/notification'
);

const response = require('../utils/response');

// ==========================
// GET NOTIFICATIONS
// ==========================

async function getNotifications(request, reply) {
    const result =
        await notificationService.getNotifications(
            request.query,
            request.user
        );

    return response.paginated(
        reply,
        result.items,
        result.pagination
    );
}

// ==========================
// GET UNREAD COUNT
// ==========================

async function getUnreadCount(request, reply) {
    const result =
        await notificationService.getUnreadCount(
            request.user
        );

    return response.success(reply, result);
}

// ==========================
// MARK NOTIFICATION AS READ
// ==========================

async function markAsRead(request, reply) {
    const result =
        await notificationService.markAsRead(
            request.params.id,
            request.user
        );

    return response.success(
        reply,
        result,
        'Đã đánh dấu thông báo là đã đọc'
    );
}

// ==========================
// MARK ALL AS READ
// ==========================

async function markAllAsRead(request, reply) {
    const result =
        await notificationService.markAllAsRead(
            request.user
        );

    return response.success(
        reply,
        result,
        'Đã đọc tất cả thông báo'
    );
}

// ==========================
// DELETE NOTIFICATION
// ==========================

async function deleteNotification(request, reply) {
    await notificationService.deleteNotification(
        request.params.id,
        request.user
    );

    return response.success(
        reply,
        null,
        'Xóa thông báo thành công'
    );
}

// ==========================
// REGISTER DEVICE
// ==========================

async function registerDevice(request, reply) {
    const result =
        await notificationService.registerDevice(
            request.body,
            request.user
        );

    return response.success(
        reply,
        result,
        'Đăng ký thiết bị thành công'
    );
}

// ==========================
// UNREGISTER DEVICE
// ==========================

async function unregisterDevice(request, reply) {
    await notificationService.unregisterDevice(
        request.body,
        request.user
    );

    return response.success(
        reply,
        null,
        'Đã hủy đăng ký thiết bị'
    );
}

// ==========================
// SEND BULK NOTIFICATIONS
// ==========================

async function sendBulkNotifications(
    request,
    reply
) {
    const result =
        await notificationService.sendBulkNotifications(
            request.body,
            request.user
        );

    return response.created(
        reply,
        result,
        'Tạo thông báo thành công'
    );
}

module.exports = {
    getNotifications,
    getUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    registerDevice,
    unregisterDevice,
    sendBulkNotifications
};
