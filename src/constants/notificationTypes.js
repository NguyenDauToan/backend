'use strict';

const NOTIFICATION_TYPES = Object.freeze({
    ORDER: 'ORDER',
    PAYMENT: 'PAYMENT',
    DELIVERY: 'DELIVERY',
    PROMOTION: 'PROMOTION',
    CHAT: 'CHAT',
    SYSTEM: 'SYSTEM',
    SUPPORT: 'SUPPORT'
});

const NOTIFICATION_TYPE_VALUES = Object.freeze(
    Object.values(NOTIFICATION_TYPES)
);

const NOTIFICATION_CHANNELS = Object.freeze({
    ORDER: 'sales_orders',
    PAYMENT: 'sales_payments',
    DELIVERY: 'sales_delivery',
    PROMOTION: 'sales_promotions',
    CHAT: 'sales_chat',
    SYSTEM: 'sales_notifications',
    SUPPORT: 'sales_support'
});

const NOTIFICATION_TITLES = Object.freeze({
    ORDER_CREATED: 'Đặt hàng thành công',
    ORDER_CONFIRMED: 'Đơn hàng đã được xác nhận',
    ORDER_SHIPPING: 'Đơn hàng đang được giao',
    ORDER_DELIVERED: 'Giao hàng thành công',
    ORDER_CANCELLED: 'Đơn hàng đã bị hủy',

    PAYMENT_SUCCESS: 'Thanh toán thành công',
    PAYMENT_FAILED: 'Thanh toán thất bại',

    REFUND_SUCCESS: 'Hoàn tiền thành công',

    NEW_MESSAGE: 'Bạn có tin nhắn mới',
    NEW_PROMOTION: 'Ưu đãi mới dành cho bạn',
    SUPPORT_REPLY: 'Nhân viên hỗ trợ đã phản hồi',

    SYSTEM_UPDATE: 'Thông báo hệ thống'
});

function getNotificationChannel(type) {
    return Object.hasOwn(NOTIFICATION_CHANNELS, type)
        ? NOTIFICATION_CHANNELS[type]
        : NOTIFICATION_CHANNELS.SYSTEM;
}

module.exports = {
    NOTIFICATION_TYPES,
    NOTIFICATION_TYPE_VALUES,
    NOTIFICATION_CHANNELS,
    NOTIFICATION_TITLES,
    getNotificationChannel
};