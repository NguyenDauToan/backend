
'use strict';

const { createHash } = require('node:crypto');

// ==========================================
// CACHE NAMESPACES
// ==========================================

const CACHE_NAMESPACE = Object.freeze({

    PRODUCT: 'product',
    PRODUCT_LIST: 'product:list',
    CATEGORY: 'category',
    USER: 'user',
    CART: 'cart',
    ORDER: 'order',
    STORE: 'store',
    VOUCHER: 'voucher',
    DASHBOARD: 'dashboard',
    SEARCH: 'search',
    SETTINGS: 'settings',
    INVENTORY: 'inventory',
    SHIPPING: 'shipping',
    NOTIFICATION: 'notification',

    // Shipper & Delivery

    SHIPPER: 'shipper',
    SHIPPER_PROFILE: 'shipper:profile',
    SHIPPER_PRESENCE: 'shipper:presence',
    SHIPPER_STATISTICS: 'shipper:statistics',
    SHIPPER_ACTIVE_DELIVERY: 'shipper:active-delivery',

    DELIVERY: 'delivery',
    DELIVERY_LOCATION: 'delivery:location',

    STORE_AVAILABLE_DELIVERIES:
        'store:available-deliveries'
});

// ==========================================
// NORMALIZE CACHE PARAMETERS
// ==========================================

function normalize(value) {

    if (value instanceof Date) {
        return value.toISOString();
    }

    if (Array.isArray(value)) {
        return value.map(normalize);
    }

    if (
        value !== null &&
        typeof value === 'object'
    ) {
        return Object.fromEntries(
            Object.keys(value)
                .sort()
                .filter(key => value[key] !== undefined)
                .map(key => [
                    key,
                    normalize(value[key])
                ])
        );
    }

    return value;
}

// ==========================================
// HASH PARAMETERS
// ==========================================

function hashParams(params = {}) {

    return createHash('sha256')
        .update(JSON.stringify(normalize(params)))
        .digest('hex');
}

// ==========================================
// SAFE KEY SEGMENT
// ==========================================

function segment(value) {

    return encodeURIComponent(String(value));
}

// ==========================================
// CACHE KEYS
// ==========================================

const CACHE_KEYS = Object.freeze({

    // ======================================
    // PRODUCT
    // ======================================

    product: id =>
        `product:${segment(id)}`,

    productBySlug: slug =>
        `product:slug:${segment(slug)}`,

    productList: (params = {}) =>
        `product:list:${hashParams(params)}`,

    productVariants: productId =>
        `product:variants:${segment(productId)}`,

    featuredProducts: (params = {}) =>
        `product:featured:${hashParams(params)}`,

    // ======================================
    // CATEGORY
    // ======================================

    category: id =>
        `category:${segment(id)}`,

    categoryList: (params = {}) =>
        `category:list:${hashParams(params)}`,

    categoryTree: () =>
        'category:tree',

    // ======================================
    // USER
    // ======================================

    userProfile: userId =>
        `user:profile:${segment(userId)}`,

    // ======================================
    // CART
    // ======================================

    cart: userId =>
        `cart:${segment(userId)}`,

    // ======================================
    // ORDER
    // ======================================

    order: (userId, orderId) =>
        `order:${segment(userId)}:${segment(orderId)}`,

    orderList: (userId, params = {}) =>
        `order:list:${segment(userId)}:${hashParams(params)}`,

    // ======================================
    // STORE
    // ======================================

    store: storeId =>
        `store:${segment(storeId)}`,

    storeList: (params = {}) =>
        `store:list:${hashParams(params)}`,

    nearestStores: (params = {}) =>
        `store:nearest:${hashParams(params)}`,

    // ======================================
    // VOUCHER
    // ======================================

    voucher: code =>
        `voucher:${segment(
            String(code).trim().toUpperCase()
        )}`,

    // ======================================
    // INVENTORY
    // ======================================

    inventory: (storeId, variantId) =>
        `inventory:${segment(storeId)}:${segment(variantId)}`,

    // ======================================
    // SEARCH
    // ======================================

    search: (params = {}) =>
        `search:${hashParams(params)}`,

    // ======================================
    // DASHBOARD
    // ======================================

    dashboard: (managerId, params = {}) =>
        `dashboard:${segment(managerId)}:${hashParams(params)}`,

    // ======================================
    // SHIPPING
    // ======================================

    shippingEstimate: (userId, params = {}) =>
        `shipping:${segment(userId)}:${hashParams(params)}`,

    // ======================================
    // NOTIFICATION
    // ======================================

    unreadNotifications: userId =>
        `notification:unread:${segment(userId)}`,

    // ======================================
    // SETTINGS
    // ======================================

    publicSettings: () =>
        'settings:public',

    // ======================================
    // SHIPPER
    // ======================================

    shipperProfile: userId =>
        `shipper:profile:${segment(userId)}`,

    shipperPresence: userId =>
        `shipper:presence:${segment(userId)}`,

    shipperActiveDelivery: userId =>
        `shipper:active-delivery:${segment(userId)}`,

    shipperStatistics: (userId, params = {}) =>
        `shipper:statistics:${segment(userId)}:${hashParams(params)}`,

    shipperList: (params = {}) =>
        `shipper:list:${hashParams(params)}`,

    shipperHistory: (userId, params = {}) =>
        `shipper:history:${segment(userId)}:${hashParams(params)}`,

    // ======================================
    // DELIVERY
    // ======================================

    delivery: deliveryId =>
        `delivery:${segment(deliveryId)}`,

    deliveryLocation: deliveryId =>
        `delivery:location:${segment(deliveryId)}`,

    deliveryLocationSync: deliveryId =>
        `delivery:location-sync:${segment(deliveryId)}`,

    deliveryLocationRate: deliveryId =>
        `delivery:location-rate:${segment(deliveryId)}`,

    // ======================================
    // AVAILABLE DELIVERIES
    // ======================================

    storeAvailableDeliveries: (
        storeId,
        params = {}
    ) =>
        `store:available-deliveries:${segment(storeId)}:${hashParams(params)}`
});

// ==========================================
// CACHE PATTERNS
// ==========================================

const CACHE_PATTERNS = Object.freeze({

    PRODUCT_LISTS: 'product:list:*',

    FEATURED_PRODUCTS: 'product:featured:*',

    CATEGORY_LISTS: 'category:list:*',

    STORE_LISTS: 'store:list:*',

    NEAREST_STORES: 'store:nearest:*',

    SEARCH_RESULTS: 'search:*',

    DASHBOARD: 'dashboard:*',

    userOrders: userId =>
        `order:list:${segment(userId)}:*`,

    // ======================================
    // SHIPPER PATTERNS
    // ======================================

    SHIPPER_LISTS: 'shipper:list:*',

    SHIPPER_PROFILES: 'shipper:profile:*',

    SHIPPER_STATISTICS: 'shipper:statistics:*',

    SHIPPER_HISTORIES: 'shipper:history:*',

    shipperStatistics: userId =>
        `shipper:statistics:${segment(userId)}:*`,

    shipperHistory: userId =>
        `shipper:history:${segment(userId)}:*`,

    // ======================================
    // DELIVERY PATTERNS
    // ======================================

    DELIVERY_LOCATIONS: 'delivery:location:*',

    STORE_AVAILABLE_DELIVERIES:
        'store:available-deliveries:*',

    storeAvailableDeliveries: storeId =>
        `store:available-deliveries:${segment(storeId)}:*`
});

// ==========================================
// EXPORTS
// ==========================================

module.exports = {

    CACHE_NAMESPACE,

    CACHE_KEYS,

    CACHE_PATTERNS,

    hashParams
};
