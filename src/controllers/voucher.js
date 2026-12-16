
'use strict';

const voucherService = require('../services/voucher');

const response = require('../utils/response');

// ==========================
// GET AVAILABLE VOUCHERS
// ==========================

async function getAvailableVouchers(request, reply) {
    const result =
        await voucherService.getAvailableVouchers();

    return response.success(
        reply,
        result
    );
}

// ==========================
// CREATE VOUCHER
// ==========================

async function createVoucher(request, reply) {
    const result = await voucherService.createVoucher(
        request.body,
        request.user
    );

    return response.created(
        reply,
        result,
        'Tạo mã giảm giá thành công'
    );
}

// ==========================
// UPDATE VOUCHER
// ==========================

async function updateVoucher(request, reply) {
    const result = await voucherService.updateVoucher(
        request.params.id,
        request.body,
        request.user
    );

    return response.success(
        reply,
        result,
        'Cập nhật mã giảm giá thành công'
    );
}

// ==========================
// DELETE VOUCHER
// ==========================

async function deleteVoucher(request, reply) {
    await voucherService.deleteVoucher(
        request.params.id,
        request.user
    );

    return response.success(
        reply,
        null,
        'Đã vô hiệu hóa mã giảm giá'
    );
}

async function getVouchers(request, reply) {
    const result = await voucherService.getVouchers(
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
    getAvailableVouchers,
    getVouchers,
    createVoucher,
    updateVoucher,
    deleteVoucher
};
