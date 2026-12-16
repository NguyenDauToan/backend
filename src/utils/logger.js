'use strict';

const pino = require('pino');

const loggerConfig = require('../config/logger');

const logger = pino(loggerConfig);

function createLogger(moduleName, bindings = {}) {
    if (
        typeof moduleName !== 'string' ||
        !moduleName.trim()
    ) {
        throw new Error('Invalid logger module');
    }

    return logger.child({
        ...bindings,
        module: moduleName
    });
}

function logError(
    moduleName,
    error,
    context = {}
) {
    const moduleLogger = createLogger(moduleName);

    moduleLogger.error(
        {
            ...context,
            err: error
        },
        'Operation failed'
    );
}

function logPerformance(
    moduleName,
    operation,
    durationMs,
    context = {}
) {
    const moduleLogger = createLogger(moduleName);

    moduleLogger.debug(
        {
            ...context,
            operation,
            durationMs
        },
        'Operation performance'
    );
}

async function measurePerformance(
    moduleName,
    operation,
    handler
) {
    const start = process.hrtime.bigint();

    try {
        return await handler();
    } finally {
        const durationMs = Number(
            process.hrtime.bigint() - start
        ) / 1000000;

        logPerformance(
            moduleName,
            operation,
            Number(durationMs.toFixed(3))
        );
    }
}

module.exports = {
    logger,
    createLogger,
    logError,
    logPerformance,
    measurePerformance
};