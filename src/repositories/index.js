
'use strict';

module.exports = {
    BaseRepository: require('./base'),

    user: require('./user'),

    auth: require('./auth'),

    category: require('./category'),

    product: require('./product'),

    inventory: require('./inventory'),

    cart: require('./cart'),

    order: require('./order'),

    payment: require('./payment'),

    address: require('./address'),

    store: require('./store'),

    voucher: require('./voucher'),

    review: require('./review'),

    chat: require('./chat'),

    notification: require('./notification'),

    // ==========================================
    // SHIPPER & DELIVERY
    // ==========================================

    shipper: require('./shipper'),

    delivery: require('./delivery')
};
