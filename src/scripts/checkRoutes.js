
'use strict';

const Fastify = require('fastify');

const registerRoutes = require('../routes');

async function main() {
    const app = Fastify({
        logger: false
    });

    try {
        await registerRoutes(app);

        await app.ready();

        console.log(
            app.printRoutes({
                commonPrefix: false
            })
        );

        console.log(
            'Routes registered successfully'
        );

    } finally {
        await app.close();
    }
}

main().catch(error => {
    console.error(
        'Route registration failed:',
        error
    );

    process.exitCode = 1;
});
