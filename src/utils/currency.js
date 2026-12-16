'use strict';

const CURRENCY = 'VND';

const formatter = new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: CURRENCY,
    maximumFractionDigits: 0
});

function validateAmount(amount) {
    if (
        !Number.isSafeInteger(amount) ||
        amount < 0
    ) {
        throw new RangeError('Invalid money amount');
    }

    return amount;
}

function formatCurrency(amount) {
    return formatter.format(
        validateAmount(amount)
    );
}

function calculateSubtotal(unitPrice, quantity) {
    validateAmount(unitPrice);

    if (
        !Number.isSafeInteger(quantity) ||
        quantity < 1
    ) {
        throw new RangeError('Invalid quantity');
    }

    return validateAmount(unitPrice * quantity);
}

function calculatePercentageDiscount(
    amount,
    percentage,
    maxDiscount = null
) {
    validateAmount(amount);

    if (
        !Number.isFinite(percentage) ||
        percentage < 0 ||
        percentage > 100
    ) {
        throw new RangeError('Invalid percentage');
    }

    const basisPoints = Math.round(percentage * 100);

    const discount = Number(
        (
            BigInt(amount) *
            BigInt(basisPoints) +
            5000n
        ) / 10000n
    );

    if (maxDiscount !== null) {
        validateAmount(maxDiscount);

        return Math.min(
            amount,
            discount,
            maxDiscount
        );
    }

    return Math.min(amount, discount);
}

function calculateFixedDiscount(amount, discount) {
    validateAmount(amount);
    validateAmount(discount);

    return Math.min(amount, discount);
}

function calculateOrderTotal({
    subtotal,
    discountAmount = 0,
    shippingFee = 0
}) {
    validateAmount(subtotal);
    validateAmount(discountAmount);
    validateAmount(shippingFee);

    if (discountAmount > subtotal) {
        throw new RangeError('Discount exceeds subtotal');
    }

    return validateAmount(
        subtotal - discountAmount + shippingFee
    );
}

function sumAmounts(amounts) {
    if (!Array.isArray(amounts)) {
        throw new Error('Invalid amounts');
    }

    return amounts.reduce((total, amount) => {
        validateAmount(amount);

        return validateAmount(total + amount);
    }, 0);
}

module.exports = {
    CURRENCY,
    validateAmount,
    formatCurrency,
    calculateSubtotal,
    calculatePercentageDiscount,
    calculateFixedDiscount,
    calculateOrderTotal,
    sumAmounts
};