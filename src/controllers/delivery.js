
'use strict';

const deliveryService = require('../services/delivery');
const cartService = require('../services/cart');

const response = require('../utils/response');

const {
    ROLES,
    ERROR_CODES
} = require('../constants');

const {
    BadRequestError,
    ForbiddenError
} = require('../errors');

// ==========================
// ESTIMATE SHIPPING
// ==========================

async function estimateShipping(request, reply) {
    if (request.user.role !== ROLES.CUSTOMER) {
        throw new ForbiddenError();
    }

    const cart = await cartService.getCart(
        request.user.id
    );

    const selectedItems = (cart.items || []).filter(
        item => item.isSelected
    );

    if (!selectedItems.length) {
        throw new BadRequestError(
            'Vui lòng chọn sản phẩm cần đặt hàng',
            ERROR_CODES.CART_EMPTY
        );
    }

    if (selectedItems.some(
        item => !item.isAvailable
    )) {
        throw new BadRequestError(
            'Giỏ hàng có sản phẩm không còn khả dụng',
            ERROR_CODES.PRODUCT_INACTIVE
        );
    }

    const items = selectedItems.map(item => ({
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity
    }));

    const result =
        await deliveryService.estimateShipping(
            request.user.id,
            {
                addressId: request.body.addressId,
                storeId: request.body.storeId
            },
            items
        );

    return response.success(
        reply,
        result,
        'Tính phí vận chuyển thành công'
    );
}

// ==========================
// GET DELIVERY BY ORDER
// ==========================

async function getDeliveryByOrder(request, reply) {
    const result =
        await deliveryService.getDeliveryByOrder(
            request.params.orderId,
            request.user
        );

    return response.success(reply, result);
}

// ==========================
// UPDATE DELIVERY LOCATION
// ==========================

async function updateLocation(request, reply) {
    if (request.user.role !== ROLES.MANAGER) {
        throw new ForbiddenError();
    }

    const result =
        await deliveryService.updateLocation(
            request.params.orderId,
            request.body.coordinates,
            request.user
        );

    return response.success(
        reply,
        result,
        'Cập nhật vị trí giao hàng thành công'
    );
}

module.exports = {
    estimateShipping,
    getDeliveryByOrder,
    updateLocation
};
