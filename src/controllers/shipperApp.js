'use strict';

const shipperAppService = require(
    '../services/shipperApp'
);

const deliveryService = require(
    '../services/delivery'
);

const response = require(
    '../utils/response'
);

// ==========================================
// GET PROFILE
// ==========================================

async function getProfile(request, reply) {

    const result =
        await shipperAppService.getProfile(
            request.user
        );

    return response.success(
        reply,
        result
    );
}

// ==========================================
// UPDATE PRESENCE
// ==========================================

async function updatePresence(request, reply) {

    const result =
        await shipperAppService.updatePresence(

            request.body,

            request.user
        );

    return response.success(

        reply,

        result,

        'Cập nhật trạng thái hoạt động thành công'
    );
}

// ==========================================
// HEARTBEAT
// ==========================================

async function heartbeat(request, reply) {

    const result =
        await shipperAppService.heartbeat(
            request.user
        );

    return response.success(
        reply,
        result
    );
}

// ==========================================
// AVAILABLE DELIVERIES
// ==========================================

async function getAvailableDeliveries(
    request,
    reply
) {

    const result =
        await deliveryService.getAvailableDeliveries(

            request.query,

            request.user
        );

    return response.paginated(

        reply,

        result.items,

        result.pagination
    );
}

// ==========================================
// ACTIVE DELIVERIES
// ==========================================

async function getActiveDeliveries(
    request,
    reply
) {

    const result =
        await deliveryService.getMyActiveDeliveries(
            request.user
        );

    return response.success(
        reply,
        result
    );
}

// ==========================================
// DELIVERY DETAIL
// ==========================================

async function getDelivery(request, reply) {

    const result =
        await deliveryService.getMyDelivery(

            request.params.deliveryId,

            request.user
        );

    return response.success(
        reply,
        result
    );
}

// ==========================================
// ACCEPT DELIVERY
// ==========================================

async function acceptDelivery(request, reply) {

    const result =
        await deliveryService.acceptDelivery(

            request.params.deliveryId,

            request.user
        );

    return response.success(

        reply,

        result,

        'Nhận đơn giao hàng thành công'
    );
}

// ==========================================
// RELEASE DELIVERY
// ==========================================

async function releaseDelivery(request, reply) {

    const result =
        await deliveryService.releaseDelivery(

            request.params.deliveryId,

            request.user
        );

    return response.success(

        reply,

        result,

        'Bỏ nhận đơn thành công'
    );
}

// ==========================================
// PICKUP DELIVERY
// ==========================================

async function pickupDelivery(request, reply) {

    const result =
        await deliveryService.pickupDelivery(

            request.params.deliveryId,

            request.user
        );

    return response.success(

        reply,

        result,

        'Xác nhận lấy hàng thành công'
    );
}

// ==========================================
// START DELIVERY
// ==========================================

async function startDelivery(request, reply) {

    const result =
        await deliveryService.startDelivery(

            request.params.deliveryId,

            request.user
        );

    return response.success(

        reply,

        result,

        'Đã bắt đầu giao hàng'
    );
}

// ==========================================
// COMPLETE DELIVERY
// ==========================================

async function completeDelivery(request, reply) {

    const result =
        await deliveryService.completeDelivery(

            request.params.deliveryId,

            request.body,

            request.user
        );

    return response.success(

        reply,

        result,

        'Giao hàng thành công'
    );
}

// ==========================================
// FAIL DELIVERY
// ==========================================

async function failDelivery(request, reply) {

    const result =
        await deliveryService.failDelivery(

            request.params.deliveryId,

            request.body,

            request.user
        );

    return response.success(

        reply,

        result,

        'Đã ghi nhận giao hàng thất bại'
    );
}

// ==========================================
// DELIVERY HISTORY
// ==========================================

async function getHistory(request, reply) {

    const result =
        await shipperAppService.getHistory(

            request.query,

            request.user
        );

    return response.paginated(

        reply,

        result.items,

        result.pagination
    );
}

// ==========================================
// STATISTICS
// ==========================================

async function getStatistics(request, reply) {

    const result =
        await shipperAppService.getStatistics(

            request.query,

            request.user
        );

    return response.success(
        reply,
        result
    );
}

// ==========================================
// PENDING COD
// ==========================================

async function getPendingCod(request, reply) {

    const result =
        await shipperAppService.getPendingCod(

            request.query,

            request.user
        );

    return response.paginated(

        reply,

        result.items,

        result.pagination
    );
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {

    getProfile,

    updatePresence,

    heartbeat,

    getAvailableDeliveries,

    getActiveDeliveries,

    getDelivery,

    acceptDelivery,

    releaseDelivery,

    pickupDelivery,

    startDelivery,

    completeDelivery,

    failDelivery,

    getHistory,

    getStatistics,

    getPendingCod
};