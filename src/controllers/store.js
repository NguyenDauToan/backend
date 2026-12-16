
'use strict';

const storeService = require('../services/store');

const response = require('../utils/response');

// ==========================
// GET STORES
// ==========================

async function getStores(request, reply) {
    const result = await storeService.getStores(
        request.query
    );

    return response.paginated(
        reply,
        result.items,
        result.pagination
    );
}

// ==========================
// GET STORE DETAIL
// ==========================

async function getStoreById(request, reply) {
    const result = await storeService.getStoreById(
        request.params.id
    );

    return response.success(reply, result);
}

// ==========================
// FIND NEAREST STORES
// ==========================

async function findNearestStores(request, reply) {
    const {
        latitude,
        longitude,
        radiusKm = 10,
        limit = 10
    } = request.query;

    const result =
        await storeService.findNearestStores(
            latitude,
            longitude,
            radiusKm,
            limit
        );

    return response.success(reply, result);
}

// ==========================
// CREATE STORE
// ==========================

async function createStore(request, reply) {
    const result = await storeService.createStore(
        request.body,
        request.user
    );

    return response.created(
        reply,
        result,
        'Tạo cửa hàng thành công'
    );
}

// ==========================
// UPDATE STORE
// ==========================

async function updateStore(request, reply) {
    const result = await storeService.updateStore(
        request.params.id,
        request.body,
        request.user
    );

    return response.success(
        reply,
        result,
        'Cập nhật cửa hàng thành công'
    );
}

// ==========================
// DELETE STORE
// ==========================

async function deleteStore(request, reply) {
    await storeService.deleteStore(
        request.params.id,
        request.user
    );

    return response.success(
        reply,
        null,
        'Vô hiệu hóa cửa hàng thành công'
    );
}

module.exports = {
    getStores,
    getStoreById,
    findNearestStores,
    createStore,
    updateStore,
    deleteStore
};
