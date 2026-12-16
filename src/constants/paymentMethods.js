'use strict';

const PAYMENT_METHODS = Object.freeze({
    COD: 'COD',
    BANK_TRANSFER: 'BANK_TRANSFER',
    MOMO: 'MOMO',
    VNPAY: 'VNPAY',
    ZALOPAY: 'ZALOPAY'
});

const PAYMENT_METHOD_VALUES = Object.freeze(
    Object.values(PAYMENT_METHODS)
);

const PAYMENT_TYPES = Object.freeze({
    PAYMENT: 'PAYMENT',
    REFUND: 'REFUND'
});

const PAYMENT_LABELS = Object.freeze({
    [PAYMENT_METHODS.COD]:
        'Thanh toán khi nhận hàng',

    [PAYMENT_METHODS.BANK_TRANSFER]:
        'Chuyển khoản ngân hàng',

    [PAYMENT_METHODS.MOMO]:
        'Ví điện tử MoMo',

    [PAYMENT_METHODS.VNPAY]:
        'Thanh toán VNPAY',

    [PAYMENT_METHODS.ZALOPAY]:
        'Ví điện tử ZaloPay'
});

const ONLINE_PAYMENT_METHODS = Object.freeze([
    PAYMENT_METHODS.MOMO,
    PAYMENT_METHODS.VNPAY,
    PAYMENT_METHODS.ZALOPAY
]);

function isOnlinePayment(method) {
    return ONLINE_PAYMENT_METHODS.includes(method);
}

function isValidPaymentMethod(method) {
    return PAYMENT_METHOD_VALUES.includes(method);
}

module.exports = {
    PAYMENT_METHODS,
    PAYMENT_METHOD_VALUES,
    PAYMENT_TYPES,
    PAYMENT_LABELS,
    ONLINE_PAYMENT_METHODS,
    isOnlinePayment,
    isValidPaymentMethod
};