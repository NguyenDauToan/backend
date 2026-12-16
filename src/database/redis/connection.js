const Redis = require('ioredis');
const pino = require('pino');

const config = require('../../config/redis');
const loggerConfig = require('../../config/logger');

const logger = pino(loggerConfig).child({
    module: 'redis'
});

const clients = new Map();
const connectionPromises = new Map();

function registerRedisEvents(client, name) {
    client.on('connect', () => {
        logger.debug({ client: name }, 'Redis connecting');
    });

    client.on('ready', () => {
        logger.info({ client: name }, 'Redis ready');
    });

    client.on('error', (error) => {
        logger.error({
            client: name,
            error: error.message
        }, 'Redis error');
    });

    client.on('close', () => {
        logger.warn({ client: name }, 'Redis connection closed');
    });

    client.on('reconnecting', (delay) => {
        logger.warn({
            client: name,
            delay
        }, 'Redis reconnecting');
    });

    client.on('end', () => {
        logger.info({ client: name }, 'Redis connection ended');
    });
}

function createRedisClient(name, options = {}) {
    if (clients.has(name)) {
        return clients.get(name);
    }

    const client = new Redis(config.url, {
        ...config.options,
        ...options,
        lazyConnect: true,
        connectionName: `sales-${name}`
    });

    registerRedisEvents(client, name);

    clients.set(name, client);

    return client;
}

async function connectRedisClient(name) {
    const client = clients.get(name);

    if (!client) {
        throw new Error(
            `Redis client "${name}" does not exist`
        );
    }

    if (client.status === 'ready') {
        return client;
    }

    if (connectionPromises.has(name)) {
        return connectionPromises.get(name);
    }

    const promise = (async () => {
        if (
            client.status === 'wait' ||
            client.status === 'end'
        ) {
            await client.connect();
        } else {
            await new Promise((resolve, reject) => {
                const cleanup = () => {
                    clearTimeout(timer);
                    client.off('ready', onReady);
                    client.off('end', onEnd);
                };

                const onReady = () => {
                    cleanup();
                    resolve();
                };

                const onEnd = () => {
                    cleanup();
                    reject(
                        new Error(`Redis ${name} disconnected`)
                    );
                };

                const timer = setTimeout(() => {
                    cleanup();

                    reject(
                        new Error(`Redis ${name} connection timeout`)
                    );
                }, 5000);

                client.once('ready', onReady);
                client.once('end', onEnd);
            });
        }

        return client;
    })();

    connectionPromises.set(name, promise);

    try {
        return await promise;
    } finally {
        connectionPromises.delete(name);
    }
}

function getRedisClient(name) {
    const client = clients.get(name);

    if (!client) {
        throw new Error(
            `Redis client "${name}" is not initialized`
        );
    }

    return client;
}

function getAllRedisClients() {
    return new Map(clients);
}

function isRedisConnected(name) {
    const client = clients.get(name);

    return Boolean(
        client && client.status === 'ready'
    );
}

async function disconnectRedisClient(name) {
    const client = clients.get(name);

    if (!client) {
        return;
    }

    try {
        if (client.status === 'ready') {
            await client.quit();
        } else {
            client.disconnect();
        }
    } catch (error) {
        client.disconnect();

        logger.warn({
            client: name,
            error: error.message
        }, 'Redis forced disconnect');
    } finally {
        clients.delete(name);
        connectionPromises.delete(name);
    }
}

async function disconnectAllRedisClients() {
    const names = Array.from(clients.keys());

    await Promise.allSettled(
        names.map(name => disconnectRedisClient(name))
    );

    logger.info('All Redis clients disconnected');
}

module.exports = {
    createRedisClient,
    connectRedisClient,
    getRedisClient,
    getAllRedisClients,
    isRedisConnected,
    disconnectRedisClient,
    disconnectAllRedisClients
};