
'use strict';

const Fastify = require('fastify');

const fastifyStatic = require('@fastify/static');

const path = require('node:path');

const fs = require('node:fs/promises');

const config = require('./src/config');

const registerPlugins = require('./src/plugins');

const registerRoutes = require('./src/routes');
const {
    registerErrorHandlers
} = require('./src/errors');

// ==========================================
// PUBLIC UPLOAD DIRECTORIES
// ==========================================

const PUBLIC_UPLOAD_DIRECTORIES = Object.freeze([
    'avatars',
    'products',
    'categories',
    'reviews'
]);

// ==========================================
// REGISTER PUBLIC FILES
// ==========================================

async function registerPublicFiles(app) {

    for (
        const directory of PUBLIC_UPLOAD_DIRECTORIES
    ) {

        const root = path.join(
            config.upload.rootDirectory,
            directory
        );

        await fs.mkdir(root, {
            recursive: true
        });

        await app.register(
            fastifyStatic,
            {
                root,

                prefix: `/uploads/${directory}/`,

                decorateReply: false,

                index: false,

                list: false,

                dotfiles: 'deny',

                cacheControl: true,

                maxAge: '1d',

                immutable: false
            }
        );
    }
}

// ==========================================
// BUILD APPLICATION
// ==========================================

async function buildApp(options = {}) {

    const app = Fastify({
        ...config.app.fastify,

        logger: config.logger,

        ...options
    });

    try {

        // ==================================
        // ERROR HANDLERS
        // ==================================

        registerErrorHandlers(app);

        // ==================================
        // SECURITY AND CORE PLUGINS
        // ==================================

        await registerPlugins(app);

        // ==================================
        // PUBLIC STATIC FILES
        // ==================================

        await registerPublicFiles(app);

        // ==================================
        // ROOT ENDPOINT
        // ==================================

        app.get('/', async () => ({
            success: true,

            service: config.app.name,

            version: config.app.version,

            message: 'Sales Backend is running'
        }));

        // ==================================
        // API ROUTES
        // ==================================

        await registerRoutes(app);

        // ==================================
        // APPLICATION READY
        // ==================================

        await app.ready();

        app.log.info(
            {
                service: config.app.name,

                version: config.app.version,

                environment:
                    config.app.environment
            },
            'Fastify application initialized'
        );

        return app;

    } catch (error) {

        try {
            await app.close();
        } catch (closeError) {
            app.log.error(
                { err: closeError },
                'Failed to close application'
            );
        }

        throw error;
    }
}

module.exports = {
    buildApp
};
