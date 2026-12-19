
'use strict';

const controller = require('../controllers/dashboard');

const validator = require('../validators/dashboard');

const {
    authenticate,
    managerOnly,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function dashboardRoutes(app) {

    // Thong ke tong quan
    app.get('/dashboard/overview', {

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.DASHBOARD_READ),
            validate({
                query: validator.overviewQuerySchema
            })
        ]

    }, controller.getOverview);


    // Bieu do doanh thu
    app.get('/dashboard/revenue', {

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.DASHBOARD_READ),
            validate({
                query: validator.revenueQuerySchema
            })
        ]

    }, controller.getRevenueChart);


    // San pham ban chay
    app.get('/dashboard/top-products', {

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.DASHBOARD_READ),
            validate({
                query: validator.topProductsQuerySchema
            })
        ]

    }, controller.getTopProducts);


    // San pham sap het hang
    app.get('/dashboard/low-stock', {

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.INVENTORY_READ),
            validate({
                query: validator.lowStockQuerySchema
            })
        ]

    }, controller.getLowStockProducts);


    // Thong ke khach hang
    app.get('/dashboard/customers', {

        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.DASHBOARD_READ),
            validate({
                query: validator.customerStatisticsQuerySchema
            })
        ]

    }, controller.getCustomerStatistics);

}

module.exports = dashboardRoutes;
