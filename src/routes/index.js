
'use strict';

const config = require('../config');

// Authentication
const authRoutes = require('./auth');

// User
const userRoutes = require('./user');

// Catalog
const categoryRoutes = require('./category');
const productRoutes = require('./product');

// Inventory
const inventoryRoutes = require('./inventory');

// Shopping cart
const cartRoutes = require('./cart');

// Voucher
const voucherRoutes = require('./voucher');

async function apiRoutes(app) {

    await app.register(authRoutes);

    await app.register(userRoutes);

    await app.register(categoryRoutes);

    await app.register(productRoutes);

    await app.register(inventoryRoutes);

    await app.register(cartRoutes);

    await app.register(voucherRoutes);
}

async function registerRoutes(app) {

    await app.register(apiRoutes, {
        prefix: config.app.apiPrefix
    });
}

module.exports = registerRoutes;
