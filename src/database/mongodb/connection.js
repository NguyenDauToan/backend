const mongoose = require('mongoose');
const pino = require('pino');

const config = require('../../config/mongodb');
const loggerConfig = require('../../config/logger');

const logger = pino(loggerConfig).child({
    module: 'mongodb'
});

let connectionPromise = null;
let eventsRegistered = false;

function registerConnectionEvents() {
    if (eventsRegistered) {
        return;
    }

    const connection = mongoose.connection;

    connection.on('connected', () => {
        logger.info('MongoDB connected');
    });

    connection.on('disconnected', () => {
        logger.warn('MongoDB disconnected');
    });

    connection.on('reconnected', () => {
        logger.info('MongoDB reconnected');
    });

    connection.on('error', (error) => {
        logger.error(
            { error: error.message },
            'MongoDB connection error'
        );
    });

    connection.on('close', () => {
        logger.info('MongoDB connection closed');
    });

    eventsRegistered = true;
}

async function connectMongoDB() {
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    if (connectionPromise) {
        return connectionPromise;
    }

    registerConnectionEvents();

    mongoose.set('strictQuery', true);
    mongoose.set('bufferCommands', false);

    connectionPromise = (async () => {
        try {
            await mongoose.connect(
                config.uri,
                config.options
            );

            logger.info({
                database: mongoose.connection.name,
                maxPoolSize: config.options.maxPoolSize,
                minPoolSize: config.options.minPoolSize
            }, 'MongoDB initialized');

            return mongoose.connection;
        } catch (error) {
            logger.error(
                { error: error.message },
                'Failed to connect MongoDB'
            );

            throw error;
        }
    })();

    try {
        return await connectionPromise;
    } finally {
        connectionPromise = null;
    }
}

async function disconnectMongoDB() {
    if (connectionPromise) {
        await connectionPromise.catch(() => {});
    }

    if (mongoose.connection.readyState === 0) {
        return;
    }

    await mongoose.disconnect();

    logger.info('MongoDB shutdown completed');
}

function getMongoConnection() {
    return mongoose.connection;
}

function isMongoConnected() {
    return mongoose.connection.readyState === 1;
}

function getMongoState() {
    const states = {
        0: 'DISCONNECTED',
        1: 'CONNECTED',
        2: 'CONNECTING',
        3: 'DISCONNECTING',
        99: 'UNINITIALIZED'
    };

    return states[mongoose.connection.readyState]
        || 'UNKNOWN';
}

module.exports = {
    connectMongoDB,
    disconnectMongoDB,
    getMongoConnection,
    isMongoConnected,
    getMongoState
};