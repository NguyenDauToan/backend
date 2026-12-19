
'use strict';

const config = require('./src/config');

const {
    createLogger
} = require('./src/utils/logger');

const {
    initializeDatabase,
    shutdownDatabase
} = require('./src/database');

const {
    initializeQueues,
    shutdownQueues
} = require('./src/queues');

const {
    initializeWorkers,
    shutdownWorkers
} = require('./src/workers');

const {
    initializeSocketServer,
    shutdownSocketServer
} = require('./src/sockets');

const {
    startOrderReconciliation,
    stopOrderReconciliation
} = require('./src/jobs/reconcileOrders');

const {
    buildApp
} = require('./app');

const logger = createLogger('server');

let app = null;

let shuttingDown = false;

let shutdownPromise = null;

let startupPromise = null;

// ==========================================
// START SERVER
// ==========================================

async function startServer() {

    logger.info(
        {
            environment:
                config.app.environment,

            version:
                config.app.version
        },
        'Starting Sales Backend'
    );

    // ======================================
    // DATABASE
    // ======================================

    await initializeDatabase();

    logger.info('Database initialized');

    // ======================================
    // QUEUES
    // ======================================

    await initializeQueues();

    logger.info('Queues initialized');

    // ======================================
    // FASTIFY APPLICATION
    // ======================================

    app = await buildApp();

    // ======================================
    // SOCKET.IO
    // ======================================

    await initializeSocketServer(app);

    logger.info('Socket.IO initialized');

    // ======================================
    // BACKGROUND WORKERS
    // ======================================

    await initializeWorkers();

    logger.info('Workers initialized');

    // ======================================
    // ORDER RECONCILIATION
    // ======================================

    startOrderReconciliation();

    if (shuttingDown) {
        return;
    }

    // ======================================
    // START HTTP SERVER
    // ======================================

    const address = await app.listen({
        host: config.app.host,

        port: config.app.port
    });

    logger.info(
        {
            address,

            port: config.app.port,

            apiPrefix:
                config.app.apiPrefix,

            environment:
                config.app.environment
        },
        'SALES BACKEND STARTED SUCCESSFULLY'
    );
}

// ==========================================
// SHUTDOWN STEP
// ==========================================

async function shutdownStep(
    name,
    operation
) {

    try {

        await operation();

        logger.info(
            { component: name },
            'Component stopped'
        );

        return true;

    } catch (error) {

        logger.error(
            {
                err: error,

                component: name
            },
            'Component shutdown failed'
        );

        return false;
    }
}

// ==========================================
// GRACEFUL SHUTDOWN
// ==========================================

function shutdown(
    reason,
    exitCode = 0
) {

    if (shutdownPromise) {

        if (exitCode !== 0) {
            process.exitCode = exitCode;
        }

        return shutdownPromise;
    }

    shuttingDown = true;

    process.exitCode = exitCode;

    shutdownPromise = (async () => {

        logger.warn(
            { reason },
            'Graceful shutdown started'
        );

        const forceShutdownTimer =
            setTimeout(() => {

                logger.fatal(
                    'Graceful shutdown timed out'
                );

                process.exit(1);

            }, config.app.shutdownTimeout || 10000);

        forceShutdownTimer.unref();

        const results = [];

        try {

            if (startupPromise) {

                await startupPromise.catch(
                    () => {}
                );
            }

            // Stop background reconciliation.

            results.push(
                await shutdownStep(
                    'Order Reconciliation',

                    stopOrderReconciliation
                )
            );

            // Disconnect Socket.IO clients
            // and close HTTP application.

            results.push(
                await shutdownStep(
                    'Socket.IO',

                    shutdownSocketServer
                )
            );

            if (app) {

                results.push(
                    await shutdownStep(
                        'Fastify',

                        async () => {
                            await app.close();
                        }
                    )
                );
            }

            // Finish active background jobs.

            results.push(
                await shutdownStep(
                    'Workers',

                    shutdownWorkers
                )
            );

            // Close queue producers.

            results.push(
                await shutdownStep(
                    'Queues',

                    shutdownQueues
                )
            );

            // Close database connections last.

            results.push(
                await shutdownStep(
                    'Database',

                    shutdownDatabase
                )
            );

            if (results.includes(false)) {

                process.exitCode = 1;
            }

            logger.info(
                {
                    exitCode:
                        process.exitCode
                },
                'Sales Backend stopped'
            );

        } finally {

            clearTimeout(
                forceShutdownTimer
            );
        }
    })();

    return shutdownPromise;
}

// ==========================================
// PROCESS SIGNALS
// ==========================================

process.on('SIGINT', () => {

    void shutdown('SIGINT');
});

process.on('SIGTERM', () => {

    void shutdown('SIGTERM');
});

// ==========================================
// UNHANDLED REJECTION
// ==========================================

process.on(
    'unhandledRejection',

    reason => {

        logger.fatal(
            { err: reason },
            'Unhandled promise rejection'
        );

        void shutdown(
            'UNHANDLED_REJECTION',
            1
        );
    }
);

// ==========================================
// UNCAUGHT EXCEPTION
// ==========================================

process.on(
    'uncaughtException',

    error => {

        logger.fatal(
            { err: error },
            'Uncaught exception'
        );

        void shutdown(
            'UNCAUGHT_EXCEPTION',
            1
        );
    }
);

// ==========================================
// BOOTSTRAP
// ==========================================

startupPromise = startServer();

startupPromise.catch(error => {

    logger.fatal(
        { err: error },
        'Sales Backend startup failed'
    );

    void shutdown(
        'STARTUP_FAILED',
        1
    );
});
