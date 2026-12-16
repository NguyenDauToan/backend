const env = require('./env');

const mongodbConfig = {
    uri: env.MONGODB_URI,

    options: {
        maxPoolSize: env.MONGODB_MAX_POOL_SIZE,

        minPoolSize: env.MONGODB_MIN_POOL_SIZE,

        maxConnecting: 2,

        connectTimeoutMS:
            env.MONGODB_CONNECT_TIMEOUT,

        serverSelectionTimeoutMS:
            env.MONGODB_SERVER_SELECTION_TIMEOUT,

        socketTimeoutMS:
            env.MONGODB_SOCKET_TIMEOUT,

        waitQueueTimeoutMS: 5000,

        maxIdleTimeMS: 60000,

        heartbeatFrequencyMS: 10000,

        retryReads: true,

        retryWrites: true,

        autoIndex:
            env.NODE_ENV !== 'production',

        autoCreate:
            env.NODE_ENV !== 'production',

        bufferCommands: false
    }
};

module.exports = mongodbConfig;
