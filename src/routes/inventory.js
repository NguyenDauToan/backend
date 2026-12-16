
'use strict';

const controller = require('../controllers/inventory');

const validator = require('../validators/inventory');

const {
    idParamsSchema
} = require('../validators/common');

const {
    authenticate,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function inventoryRoutes(app) {

    // Danh sach ton kho
    app.get('/admin/inventory', {
        preHandler: [
            authenticate,
            requirePermission(PERMISSIONS.INVENTORY_READ),
            validate({
                query: validator.inventoryQuerySchema
            })
        ]
    }, controller.getInventory);

    // San pham sap het hang
    app.get('/admin/inventory/low-stock', {
        preHandler: [
            authenticate,
            requirePermission(PERMISSIONS.INVENTORY_READ),
            validate({
                query: validator.inventoryQuerySchema
            })
        ]
    }, controller.getLowStock);

    // Chi tiet ton kho
    app.get('/admin/inventory/:id', {
        preHandler: [
            authenticate,
            requirePermission(PERMISSIONS.INVENTORY_READ),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.getInventoryById);

    // Nhap hang
    app.post('/admin/inventory/import', {
        preHandler: [
            authenticate,
            requirePermission(PERMISSIONS.INVENTORY_IMPORT),
            validate({
                body: validator.importStockSchema
            })
        ]
    }, controller.importStock);

    // Xuat hang
    app.post('/admin/inventory/export', {
        preHandler: [
            authenticate,
            requirePermission(PERMISSIONS.INVENTORY_EXPORT),
            validate({
                body: validator.exportStockSchema
            })
        ]
    }, controller.exportStock);

    // Dieu chinh ton kho
    app.post('/admin/inventory/adjust', {
        preHandler: [
            authenticate,
            requirePermission(PERMISSIONS.INVENTORY_ADJUST),
            validate({
                body: validator.adjustStockSchema
            })
        ]
    }, controller.adjustStock);

    // Cap nhat nguong canh bao ton kho
    app.patch('/admin/inventory/:id/threshold', {
        preHandler: [
            authenticate,
            requirePermission(PERMISSIONS.INVENTORY_ADJUST),
            validate({
                params: idParamsSchema,
                body: validator.updateStockThresholdSchema
            })
        ]
    }, controller.updateStockThreshold);
}

module.exports = inventoryRoutes;
