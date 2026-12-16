
'use strict';

const controller = require('../controllers/voucher');

const validator = require('../validators/voucher');

const {
    idParamsSchema,
    paginationSchema
} = require('../validators/common');

const {
    authenticate,
    customerOnly,
    managerOnly,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function voucherRoutes(app) {

    // Danh sach voucher kha dung cho khach hang
    app.get('/vouchers', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.VOUCHER_READ)
        ]
    }, controller.getAvailableVouchers);

    // Danh sach voucher danh cho quan ly
    app.get('/admin/vouchers', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.VOUCHER_READ),
            validate({
                query: paginationSchema
            })
        ]
    }, controller.getVouchers);

    // Tao voucher
    app.post('/admin/vouchers', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.VOUCHER_CREATE),
            validate({
                body: validator.createVoucherSchema
            })
        ]
    }, controller.createVoucher);

    // Cap nhat voucher
    app.patch('/admin/vouchers/:id', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.VOUCHER_UPDATE),
            validate({
                params: idParamsSchema,
                body: validator.updateVoucherSchema
            })
        ]
    }, controller.updateVoucher);

    // Xoa hoac vo hieu hoa voucher
    app.delete('/admin/vouchers/:id', {
        preHandler: [
            authenticate,
            managerOnly,
            requirePermission(PERMISSIONS.VOUCHER_DELETE),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.deleteVoucher);
}

module.exports = voucherRoutes;
