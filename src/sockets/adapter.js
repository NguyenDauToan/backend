
'use strict';

const {
    createAdapter
} = require('@socket.io/redis-adapter');

const {
    getSocketPubClient,
    getSocketSubClient
} = require('../database/redis/clients');

const config = require('../config');

function registerRedisAdapter(io) {

    const pubClient = getSocketPubClient();

    const subClient = getSocketSubClient();

    if (!pubClient || !subClient) {
        throw new Error(
            'Socket Redis clients are not initialized'
        );
    }

    if (
        pubClient.status !== 'ready' ||
        subClient.status !== 'ready'
    ) {
        throw new Error(
            'Socket Redis clients are not ready'
        );
    }

    io.adapter(
        createAdapter(
            pubClient,
            subClient,
            {
                key: config.socket.redisAdapter.key,

                requestsTimeout:
                    config.socket.redisAdapter.requestsTimeout
            }
        )
    );

    return io;
}

module.exports = registerRedisAdapter;
