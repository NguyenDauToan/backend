
'use strict';

const database = require('../database');

const config = require('../config');

const {
    ROLES
} = require('../constants');

const {
    ForbiddenError
} = require('../errors');

// ==========================
// LIVENESS
// ==========================

async function liveness(request, reply) {
    return reply.code(200).send({
        status: 'UP',

        timestamp: new Date().toISOString()
    });
}

// ==========================
// DATABASE HEALTH
// ==========================

async function getDatabaseHealth() {
    try {
        const result =
            await database.checkDatabaseHealth();

        return {
            result,

            healthy: result?.status === 'UP'
        };
    } catch (error) {
        return {
            result: null,

            healthy: false
        };
    }
}

// ==========================
// READINESS
// ==========================

async function readiness(request, reply) {
    const { healthy } =
        await getDatabaseHealth();

    return reply.code(
        healthy ? 200 : 503
    ).send({
        status: healthy ? 'UP' : 'DOWN',

        timestamp: new Date().toISOString()
    });
}

// ==========================
// DETAILED HEALTH
// ==========================

async function getHealth(request, reply) {
    if (
        !request.user ||
        request.user.role !== ROLES.MANAGER
    ) {
        throw new ForbiddenError(
            'Bạn không có quyền xem trạng thái hệ thống'
        );
    }

    const { healthy, result } =
        await getDatabaseHealth();

    const memory = process.memoryUsage();

    const toMB = bytes =>
        Number(
            (bytes / 1024 / 1024).toFixed(2)
        );

    return reply.code(
        healthy ? 200 : 503
    ).send({
        status: healthy ? 'UP' : 'DOWN',

        app: {
            name: config.app.name,

            version: config.app.version,

            environment: config.app.environment
        },

        server: {
            uptimeSeconds: Math.floor(
                process.uptime()
            ),

            memory: {
                rssMB: toMB(memory.rss),

                heapTotalMB: toMB(memory.heapTotal),

                heapUsedMB: toMB(memory.heapUsed),

                externalMB: toMB(memory.external)
            }
        },

        database: {
            status: healthy ? 'UP' : 'DOWN'
        },

        timestamp: new Date().toISOString()
    });
}

module.exports = {
    liveness,
    readiness,
    getHealth
};
