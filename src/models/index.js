
'use strict';

// ==========================================
// USER MODELS
// ==========================================

const User = require('./user/User');

const RefreshToken = require(
    './user/RefreshToken'
);

const ShipperProfile = require(
    './user/ShipperProfile'
);

// ==========================================
// PRODUCT MODELS
// ==========================================

const Category = require(
    './product/Category'
);

const Product = require(
    './product/Product'
);

const ProductVariant = require(
    './product/ProductVariant'
);

const Inventory = require(
    './product/Inventory'
);

const InventoryTransaction = require(
    './product/InventoryTransaction'
);

// ==========================================
// CART & ORDER MODELS
// ==========================================

const Cart = require('./cart/Cart');

const Order = require('./cart/Order');

const Payment = require('./cart/Payment');

// ==========================================
// MAPS & DELIVERY MODELS
// ==========================================

const Address = require('./maps/Address');

const Store = require('./maps/Store');

const Delivery = require('./maps/Delivery');

// ==========================================
// VOUCHER & CUSTOMER MODELS
// ==========================================

const Voucher = require(
    './voucher/Voucher'
);

const VoucherUsage = require(
    './voucher/VoucherUsage'
);

const Review = require(
    './voucher/Review'
);

const Favorite = require(
    './voucher/Favorite'
);

// ==========================================
// NOTIFICATION & SUPPORT MODELS
// ==========================================

const Notification = require(
    './notifications/Notification'
);

const DeviceToken = require(
    './notifications/DeviceToken'
);

const Conversation = require(
    './notifications/Conversation'
);

const Message = require(
    './notifications/Message'
);

const SupportTicket = require(
    './notifications/SupportTicket'
);

const AuditLog = require(
    './notifications/AuditLog'
);

const Setting = require(
    './notifications/Setting'
);

// ==========================================
// EXPORT MODELS
// ==========================================

module.exports = {

    // User
    User,
    RefreshToken,
    ShipperProfile,

    // Product
    Category,
    Product,
    ProductVariant,
    Inventory,
    InventoryTransaction,

    // Cart & Order
    Cart,
    Order,
    Payment,

    // Maps & Delivery
    Address,
    Store,
    Delivery,

    // Voucher & Customer
    Voucher,
    VoucherUsage,
    Review,
    Favorite,

    // Notification & Support
    Notification,
    DeviceToken,
    Conversation,
    Message,
    SupportTicket,
    AuditLog,
    Setting
};
