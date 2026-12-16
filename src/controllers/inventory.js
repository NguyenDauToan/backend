
'use strict';

const inventoryService = require(
    '../services/inventory'
);

const response = require('../utils/response');

const {
    BadRequestError
} = require('../errors');

// ==========================
// IDEMPOTENCY KEY
// ==========================

function getMovementData(request, action) {
    const key = request.headers['idempotency-key'];

    if (
        typeof key !== 'string' ||
        !/^[a-zA-Z0-9_-]{16,128}$/.test(key)
    ) {
        throw new BadRequestError(
            'Idempotency-Key không hợp lệ'
        );
    }

    return {
        ...request.body,

        operationId:
            `${action}:${request.user.id}:${key}`
    };
}

// ==========================
// GET INVENTORY LIST
// ==========================

async function getInventory(request, reply) {
    const result =
        await inventoryService.getInventories(
            request.query,
            request.user
        );

    return response.paginated(
        reply,

        result.items,

        result.pagination
    );
}

// ==========================
// GET INVENTORY DETAIL
// ==========================

async function getInventoryById(request, reply) {
    const result =
        await inventoryService.getInventoryById(
            request.params.id,

            request.user
        );

    return response.success(
        reply,
        result
    );
}

// ==========================
// IMPORT STOCK
// ==========================

async function importStock(request, reply) {
    const result =
        await inventoryService.importStock(
            getMovementData(request, 'import'),

            request.user
        );

    return response.success(
        reply,

        result,

        'Nhập hàng thành công'
    );
}

// ==========================
// EXPORT STOCK
// ==========================

async function exportStock(request, reply) {
    const result =
        await inventoryService.exportStock(
            getMovementData(request, 'export'),

            request.user
        );

    return response.success(
        reply,

        result,

        'Xuất hàng thành công'
    );
}

// ==========================
// ADJUST STOCK
// ==========================

async function adjustStock(request, reply) {
    const result =
        await inventoryService.adjustStock(
            getMovementData(request, 'adjust'),

            request.user
        );

    return response.success(
        reply,

        result,

        'Điều chỉnh tồn kho thành công'
    );
}

// ==========================
// UPDATE STOCK THRESHOLD
// ==========================

async function updateStockThreshold(request, reply) {
    const result =
        await inventoryService.updateStockThreshold(
            request.params.id,

            request.body.lowStockThreshold,

            request.user
        );

    return response.success(
        reply,

        result,

        'Cập nhật ngưỡng tồn kho thành công'
    );
}

// ==========================
// GET LOW STOCK
// ==========================

async function getLowStock(request, reply) {
    const result =
        await inventoryService.getLowStock(
            request.query,

            request.user
        );

    return response.paginated(
        reply,

        result.items,

        result.pagination
    );
}

module.exports = {
    getInventory,
    getInventoryById,
    importStock,
    exportStock,
    adjustStock,
    updateStockThreshold,
    getLowStock
};
