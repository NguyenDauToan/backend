
'use strict';

const config = require('../config');

// Authentication
const authRoutes = require('./auth');

// User management
const userRoutes = require('./user');

// Product catalog
const categoryRoutes = require('./category');
const productRoutes = require('./product');

// Inventory management
const inventoryRoutes = require('./inventory');

// Shopping cart
const cartRoutes = require('./cart');

// Voucher
const voucherRoutes = require('./voucher');

// Address and Google Maps
const addressRoutes = require('./address');

// Store management
const storeRoutes = require('./store');

// Delivery
const deliveryRoutes = require('./delivery');

// Order management
const orderRoutes = require('./order');

// Payment
const paymentRoutes = require('./payment');

// Review and Favorite
const reviewRoutes = require('./review');

// Chat and Support
const chatRoutes = require('./chat');

// Notification
const notificationRoutes = require('./notification');

// Dashboard
const dashboardRoutes = require('./dashboard');

// System settings
const settingRoutes = require('./setting');

// File upload
const uploadRoutes = require('./upload');

// Health check
const healthRoutes = require('./health');

const shipperAppRoutes = require('./shipperApp');

async function apiRoutes(app) {

    await app.register(authRoutes);

    await app.register(userRoutes);

    await app.register(categoryRoutes);

    await app.register(productRoutes);

    await app.register(inventoryRoutes);

    await app.register(cartRoutes);

    await app.register(voucherRoutes);

    await app.register(addressRoutes);

    await app.register(storeRoutes);

    await app.register(deliveryRoutes);

    await app.register(orderRoutes);

    await app.register(paymentRoutes);

    await app.register(reviewRoutes);

    await app.register(chatRoutes);

    await app.register(notificationRoutes);

    await app.register(dashboardRoutes);

    await app.register(settingRoutes);

    await app.register(uploadRoutes);

    await app.register(healthRoutes);
    
    await app.register(shipperAppRoutes);
}


async function registerRoutes(app) {

    await app.register(apiRoutes, {
        prefix: config.app.apiPrefix
    });
}

module.exports = registerRoutes;
