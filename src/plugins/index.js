
'use strict';

const registerCors = require('./cors');

const registerHelmet = require('./helmet');

const registerJwt = require('./jwt');

const registerRateLimit = require('./rateLimit');

const registerMultipart = require('./multipart');

async function registerPlugins(app) {

    app.log.info(
        'Registering application plugins...'
    );

    // 1. Cross-Origin Resource Sharing
    await registerCors(app);

    // 2. HTTP Security Headers
    await registerHelmet(app);

    // 3. JWT Authentication
    await registerJwt(app);

    // 4. Redis Rate Limiting
    await registerRateLimit(app);

    // 5. Multipart File Upload
    await registerMultipart(app);

    app.log.info(
        'All application plugins registered'
    );
}

module.exports = registerPlugins;
