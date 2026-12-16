module.exports = {
    // User
    User: require('./user/User'),
    RefreshToken: require('./user/RefreshToken'),

    // Product
    Category: require('./product/Category'),
    Product: require('./product/Product'),
    ProductVariant: require('./product/ProductVariant'),
    Inventory: require('./product/Inventory'),
    InventoryTransaction: require('./product/InventoryTransaction'),

    // Cart & Order
    Cart: require('./cart/Cart'),
    Order: require('./cart/Order'),
    Payment: require('./cart/Payment'),

    // Google Maps & Delivery
    Address: require('./maps/Address'),
    Delivery: require('./maps/Delivery'),
    Store: require('./maps/Store'),

    // Voucher & Customer Engagement
    Favorite: require('./voucher/Favorite'),
    Review: require('./voucher/Review'),
    Voucher: require('./voucher/Voucher'),
    VoucherUsage: require('./voucher/VoucherUsage'),

    // Notifications & Support & System
    AuditLog: require('./notifications/AuditLog'),
    Conversation: require('./notifications/Conversation'),
    DeviceToken: require('./notifications/DeviceToken'),
    Message: require('./notifications/Message'),
    Notification: require('./notifications/Notification'),
    Setting: require('./notifications/Setting'),
    SupportTicket: require('./notifications/SupportTicket')
};