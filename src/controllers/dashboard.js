
'use strict';

const dashboardService = require(
    '../services/dashboard'
);

const response = require('../utils/response');

const { ROLES } = require('../constants');

const { ForbiddenError } = require('../errors');

// ==========================
// CHECK MANAGER
// ==========================

function assertManager(actor) {
    if (!actor || actor.role !== ROLES.MANAGER) {
        throw new ForbiddenError(
            'Bạn không có quyền xem thống kê'
        );
    }
}

// ==========================
// DASHBOARD OVERVIEW
// ==========================

async function getOverview(request, reply) {
    assertManager(request.user);

    const result =
        await dashboardService.getOverview(
            request.query,
            request.user
        );

    return response.success(reply, result);
}

// ==========================
// REVENUE CHART
// ==========================

async function getRevenueChart(request, reply) {
    assertManager(request.user);

    const result =
        await dashboardService.getRevenueChart(
            request.query,
            request.user
        );

    return response.success(reply, result);
}

// ==========================
// TOP PRODUCTS
// ==========================

async function getTopProducts(request, reply) {
    assertManager(request.user);

    const result =
        await dashboardService.getTopProducts(
            request.query,
            request.user
        );

    return response.success(reply, result);
}

// ==========================
// LOW STOCK PRODUCTS
// ==========================

async function getLowStockProducts(request, reply) {
    assertManager(request.user);

    const result =
        await dashboardService.getLowStockProducts(
            request.query,
            request.user
        );

    return response.success(reply, result);
}

// ==========================
// CUSTOMER STATISTICS
// ==========================

async function getCustomerStatistics(request, reply) {
    assertManager(request.user);

    const result =
        await dashboardService.getCustomerStatistics(
            request.query,
            request.user
        );

    return response.success(reply, result);
}

module.exports = {
    getOverview,
    getRevenueChart,
    getTopProducts,
    getLowStockProducts,
    getCustomerStatistics
};
