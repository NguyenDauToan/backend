
'use strict';

const addressService = require('../services/address');
const deliveryService = require('../services/delivery');

const response = require('../utils/response');

// ==========================
// GET ADDRESSES
// ==========================

async function getAddresses(request, reply) {
    const result = await addressService.getAddresses(
        request.user.id
    );

    return response.success(reply, result);
}

// ==========================
// GET ADDRESS DETAIL
// ==========================

async function getAddressById(request, reply) {
    const result = await addressService.getAddressById(
        request.user.id,
        request.params.id
    );

    return response.success(reply, result);
}

// ==========================
// GET DEFAULT ADDRESS
// ==========================

async function getDefaultAddress(request, reply) {
    const result =
        await addressService.getDefaultAddress(
            request.user.id
        );

    return response.success(reply, result);
}

// ==========================
// CREATE ADDRESS
// ==========================

async function createAddress(request, reply) {
    const result = await addressService.createAddress(
        request.user.id,
        request.body
    );

    return response.created(
        reply,
        result,
        'Thêm địa chỉ thành công'
    );
}

// ==========================
// UPDATE ADDRESS
// ==========================

async function updateAddress(request, reply) {
    const result = await addressService.updateAddress(
        request.user.id,
        request.params.id,
        request.body
    );

    return response.success(
        reply,
        result,
        'Cập nhật địa chỉ thành công'
    );
}

// ==========================
// SET DEFAULT ADDRESS
// ==========================

async function setDefaultAddress(request, reply) {
    const result =
        await addressService.setDefaultAddress(
            request.user.id,
            request.params.id
        );

    return response.success(
        reply,
        result,
        'Đã cập nhật địa chỉ mặc định'
    );
}

// ==========================
// DELETE ADDRESS
// ==========================

async function deleteAddress(request, reply) {
    await addressService.deleteAddress(
        request.user.id,
        request.params.id
    );

    return response.success(
        reply,
        null,
        'Xóa địa chỉ thành công'
    );
}

// ==========================
// GOOGLE MAPS AUTOCOMPLETE
// ==========================

async function autocomplete(request, reply) {
    const result = await deliveryService.autocomplete(
        request.query.input,
        request.query.sessionToken
    );

    return response.success(reply, result);
}

// ==========================
// GOOGLE PLACE DETAILS
// ==========================

async function getPlaceDetails(request, reply) {
    const result =
        await deliveryService.getPlaceDetails(
            request.query.placeId,
            request.query.sessionToken
        );

    return response.success(reply, result);
}

// ==========================
// REVERSE GEOCODING
// ==========================

async function reverseGeocode(request, reply) {
    const result =
        await deliveryService.reverseGeocode(
            request.query.latitude,
            request.query.longitude
        );

    return response.success(reply, result);
}

module.exports = {
    getAddresses,
    getAddressById,
    getDefaultAddress,
    createAddress,
    updateAddress,
    setDefaultAddress,
    deleteAddress,
    autocomplete,
    getPlaceDetails,
    reverseGeocode
};
