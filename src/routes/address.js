
'use strict';

const controller = require('../controllers/address');

const validator = require('../validators/address');

const deliveryValidator = require('../validators/delivery');

const {
    idParamsSchema
} = require('../validators/common');

const {
    authenticate,
    customerOnly,
    requirePermission,
    validate
} = require('../middleware');

const {
    PERMISSIONS
} = require('../constants');

async function addressRoutes(app) {

    // Lay danh sach dia chi
    app.get('/addresses', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ADDRESS_READ)
        ]
    }, controller.getAddresses);

    // Lay dia chi mac dinh
    app.get('/addresses/default', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ADDRESS_READ)
        ]
    }, controller.getDefaultAddress);

    // Lay chi tiet dia chi
    app.get('/addresses/:id', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ADDRESS_READ),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.getAddressById);

    // Them dia chi
    app.post('/addresses', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ADDRESS_MANAGE),
            validate({
                body: validator.createAddressSchema
            })
        ]
    }, controller.createAddress);

    // Cap nhat dia chi
    app.patch('/addresses/:id', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ADDRESS_MANAGE),
            validate({
                params: idParamsSchema,
                body: validator.updateAddressSchema
            })
        ]
    }, controller.updateAddress);

    // Dat dia chi mac dinh
    app.patch('/addresses/:id/default', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ADDRESS_MANAGE),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.setDefaultAddress);

    // Xoa dia chi
    app.delete('/addresses/:id', {
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ADDRESS_MANAGE),
            validate({
                params: idParamsSchema
            })
        ]
    }, controller.deleteAddress);

    // Google Maps Autocomplete
    app.get('/maps/autocomplete', {
        config: {
            rateLimit: {
                max: 60,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ADDRESS_READ),
            validate({
                query: validator.autocompleteQuerySchema
            })
        ]
    }, controller.autocomplete);

    // Google Maps Place Details
    app.get('/maps/place-details', {
        config: {
            rateLimit: {
                max: 30,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ADDRESS_READ),
            validate({
                query: validator.placeDetailsQuerySchema
            })
        ]
    }, controller.getPlaceDetails);

    // Chuyen toa do thanh dia chi
    app.get('/maps/reverse-geocode', {
        config: {
            rateLimit: {
                max: 20,
                timeWindow: 60000
            }
        },
        preHandler: [
            authenticate,
            customerOnly,
            requirePermission(PERMISSIONS.ADDRESS_READ),
            validate({
                query: deliveryValidator.reverseGeocodeQuerySchema
            })
        ]
    }, controller.reverseGeocode);
}

module.exports = addressRoutes;
