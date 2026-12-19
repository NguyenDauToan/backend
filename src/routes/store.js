
'use strict';

const controller = require('../controllers/store');

const validator = require('../validators/store');

const {
    idParamsSchema
} = require('../validators/common');

const {
    authenticate,
    managerOnly,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function storeRoutes(app) {

    // ==========================================
    // PUBLIC ROUTES
    // ==========================================

    // Danh sach cua hang dang hoat dong
    app.get('/stores', {
        config: {
            rateLimit: {
                max: 120,
                timeWindow: 60000
            }
        }
    }, controller.getStores);

    // Tim cua hang gan nhat
    app.get('/stores/nearest', {
        config: {
            rateLimit: {
                max: 60,
                timeWindow: 60000
            }
        },
        preHandler: [
            validate({
                query: validator.nearestStoresQuerySchema
            })
        ]
    }, controller.findNearestStores);

    // Chi tiet cua hang
    app.get('/stores/:id', {
        preHandler: [
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.getStoreById);

    // ==========================================
    // MANAGER ROUTES
    // ==========================================

    // Tao cua hang
    app.post('/admin/stores', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(
                PERMISSIONS.STORE_CREATE
            ),
            validate({
                body: validator.createStoreSchema
            })
        ]
    }, controller.createStore);

    // Cap nhat cua hang
    app.patch('/admin/stores/:id', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(
                PERMISSIONS.STORE_UPDATE
            ),
            validate({
                params: idParamsSchema,
                body: validator.updateStoreSchema
            })
        ]
    }, controller.updateStore);

    // Xoa hoac vo hieu hoa cua hang
    app.delete('/admin/stores/:id', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(
                PERMISSIONS.STORE_DELETE
            ),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.deleteStore);
}

module.exports = storeRoutes;
