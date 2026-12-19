'use strict';

module.exports = {
    ...require('./roles'),
    ...require('./permissions'),
    ...require('./status'),
    ...require('./errorCodes'),
    ...require('./httpStatus'),
    ...require('./messages'),
    ...require('./cacheKeys'),
    ...require('./queueNames'),
    ...require('./jobNames'),
    ...require('./socketEvents'),
    ...require('./paymentMethods'),
    ...require('./notificationTypes'),
    ...require('./inventoryTypes'),
    ...require('./pagination'),
    ...require('./shipper'),
};