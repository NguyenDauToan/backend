const { performance } = require('node:perf_hooks');

const {
    getMongoConnection,
    getMongoState,
    isMongoConnected
} = require('./connection');

async function checkMongoHealth() {
    const startTime = performance.now();

    try {
        if (!isMongoConnected()) {
            return {
                service: 'mongodb',
                status: 'DOWN',
                connected: false,
                state: getMongoState(),
                latencyMs: null
            };
        }

        const connection = getMongoConnection();

        await connection.db.command(
            { ping: 1 },
            { timeoutMS: 3000 }
        );

        const latencyMs = Number(
            (performance.now() - startTime).toFixed(2)
        );

        return {
            service: 'mongodb',
            status: 'UP',
            connected: true,
            state: getMongoState(),
            database: connection.name,
            latencyMs,
            timestamp: new Date().toISOString()
        };
    } catch (error) {
        return {
            service: 'mongodb',
            status: 'DOWN',
            connected: isMongoConnected(),
            state: getMongoState(),
            latencyMs: Number(
                (performance.now() - startTime).toFixed(2)
            ),
            error: error.message,
            timestamp: new Date().toISOString()
        };
    }
}

module.exports = {
    checkMongoHealth
};