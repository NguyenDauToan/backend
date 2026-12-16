'use strict';

const { createHash } = require('node:crypto');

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
    NOTIFICATION: 'notification'
});

function normalize(value) {
    if (value instanceof Date) {
        return value.toISOString();
    }

    if (Array.isArray(value)) {
        return value.map(normalize);
    }

    if (value !== null && typeof value === 'object') {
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

function hashParams(params = {}) {
    return createHash('sha256')
        .update(JSON.stringify(normalize(params)))
        .digest('hex');
}

function segment(value) {
    return encodeURIComponent(String(value));
}

const CACHE_KEYS = Object.freeze({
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

    category: id =>
        `category:${segment(id)}`,

    categoryList: (params = {}) =>
        `category:list:${hashParams(params)}`,

    categoryTree: () =>
        'category:tree',

    userProfile: userId =>
        `user:profile:${segment(userId)}`,

    cart: userId =>
        `cart:${segment(userId)}`,

    order: (userId, orderId) =>
        `order:${segment(userId)}:${segment(orderId)}`,

    orderList: (userId, params = {}) =>
        `order:list:${segment(userId)}:${hashParams(params)}`,

    store: storeId =>
        `store:${segment(storeId)}`,

    storeList: (params = {}) =>
        `store:list:${hashParams(params)}`,

    nearestStores: (params = {}) =>
        `store:nearest:${hashParams(params)}`,

    voucher: code =>
        `voucher:${segment(String(code).trim().toUpperCase())}`,

    inventory: (storeId, variantId) =>
        `inventory:${segment(storeId)}:${segment(variantId)}`,

    search: (params = {}) =>
        `search:${hashParams(params)}`,

    dashboard: (managerId, params = {}) =>
        `dashboard:${segment(managerId)}:${hashParams(params)}`,

    shippingEstimate: (userId, params = {}) =>
        `shipping:${segment(userId)}:${hashParams(params)}`,

    unreadNotifications: userId =>
        `notification:unread:${segment(userId)}`,

    publicSettings: () =>
        'settings:public'
});

const CACHE_PATTERNS = Object.freeze({
    PRODUCT_LISTS: 'product:list:*',
    FEATURED_PRODUCTS: 'product:featured:*',
    CATEGORY_LISTS: 'category:list:*',
    STORE_LISTS: 'store:list:*',
    NEAREST_STORES: 'store:nearest:*',
    SEARCH_RESULTS: 'search:*',
    DASHBOARD: 'dashboard:*',

    userOrders: userId =>
        `order:list:${segment(userId)}:*`
});

module.exports = {
    CACHE_NAMESPACE,
    CACHE_KEYS,
    CACHE_PATTERNS,
    hashParams
};