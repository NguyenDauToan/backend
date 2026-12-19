'use strict';

module.exports = {
    ...require('./auth'),

    ...require('./authorize'),

    ...require('./validate'),

    ...require('./rateLimit'),

    ...require('./upload'),
    
    ...require('./shipper'),
};