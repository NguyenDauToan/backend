
'use strict';

const {
    registerUpload
} = require('../middleware/upload');

async function registerMultipart(app) {

    if (typeof registerUpload !== 'function') {
        throw new Error(
            'Upload middleware is invalid'
        );
    }

    await registerUpload(app);

    app.log.info(
        'Multipart plugin registered'
    );
}

module.exports = registerMultipart;
