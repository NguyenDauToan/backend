const { performance } = require('node:perf_hooks');

const {
    getAllRedisClients
} = require('./connection');

const {
    REDIS_CLIENTS
} = require('./clients');

async function checkRedisHealth() {
    const startTime = performance.now();

    try {
        const clients = getAllRedisClients();

        const expectedClients = Object.values(
            REDIS_CLIENTS
        );

        const clientStates = expectedClients.map(name => {
            const client = clients.get(name);

            return {
                name,
                status: client
                    ? client.status
                    : 'not-initialized',
                connected: client?.status === 'ready'
            };
        });

        const cacheClient = clients.get(
            REDIS_CLIENTS.CACHE
        );

        if (!cacheClient || cacheClient.status !== 'ready') {
            return {
                service: 'redis',
                status: 'DOWN',
                connected: false,
                latencyMs: null,
                clients: clientStates
            };
        }

        const response = await cacheClient.ping();

        const allReady = clientStates.every(
            client => client.connected
        );

        const latencyMs = Number(
            (performance.now() - startTime).toFixed(2)
        );

        return {
            service: 'redis',
            status: response !== 'PONG'
                ? 'DOWN'
                : allReady
                    ? 'UP'
                    : 'DEGRADED',
            connected: response === 'PONG',
            latencyMs,
            totalClients: clientStates.length,
            clients: clientStates,
            timestamp: new Date().toISOString()
        };
    } catch (error) {
        return {
            service: 'redis',
            status: 'DOWN',
            connected: false,
            latencyMs: Number(
                (performance.now() - startTime).toFixed(2)
            ),
            error: error.message,
            timestamp: new Date().toISOString()
        };
    }
}

module.exports = {
    checkRedisHealth
};