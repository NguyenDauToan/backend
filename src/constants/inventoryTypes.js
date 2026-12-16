'use strict';

const INVENTORY_TYPES = Object.freeze({
    IMPORT: 'IMPORT',
    EXPORT: 'EXPORT',
    RESERVE: 'RESERVE',
    RELEASE: 'RELEASE',
    SALE: 'SALE',
    RETURN: 'RETURN',
    ADJUSTMENT: 'ADJUSTMENT'
});

const INVENTORY_TYPE_VALUES = Object.freeze(
    Object.values(INVENTORY_TYPES)
);

const INVENTORY_LABELS = Object.freeze({
    [INVENTORY_TYPES.IMPORT]: 'Nhập kho',
    [INVENTORY_TYPES.EXPORT]: 'Xuất kho',
    [INVENTORY_TYPES.RESERVE]: 'Giữ hàng',
    [INVENTORY_TYPES.RELEASE]: 'Giải phóng hàng',
    [INVENTORY_TYPES.SALE]: 'Bán hàng',
    [INVENTORY_TYPES.RETURN]: 'Nhập hàng trả lại',
    [INVENTORY_TYPES.ADJUSTMENT]: 'Điều chỉnh tồn kho'
});

const INVENTORY_MOVEMENTS = Object.freeze({
    [INVENTORY_TYPES.IMPORT]: Object.freeze({
        quantity: 1,
        reservedQuantity: 0
    }),

    [INVENTORY_TYPES.EXPORT]: Object.freeze({
        quantity: -1,
        reservedQuantity: 0
    }),

    [INVENTORY_TYPES.RESERVE]: Object.freeze({
        quantity: 0,
        reservedQuantity: 1
    }),

    [INVENTORY_TYPES.RELEASE]: Object.freeze({
        quantity: 0,
        reservedQuantity: -1
    }),

    [INVENTORY_TYPES.SALE]: Object.freeze({
        quantity: -1,
        reservedQuantity: -1
    }),

    [INVENTORY_TYPES.RETURN]: Object.freeze({
        quantity: 1,
        reservedQuantity: 0
    })
});

function getInventoryMovement(type, amount) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error('Invalid inventory quantity');
    }

    if (!Object.hasOwn(INVENTORY_MOVEMENTS, type)) {
        throw new Error('Invalid inventory movement type');
    }

    const movement = INVENTORY_MOVEMENTS[type];

    return {
        quantity: movement.quantity * amount,
        reservedQuantity:
            movement.reservedQuantity * amount
    };
}

module.exports = {
    INVENTORY_TYPES,
    INVENTORY_TYPE_VALUES,
    INVENTORY_LABELS,
    INVENTORY_MOVEMENTS,
    getInventoryMovement
};