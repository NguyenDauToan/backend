'use strict';

const { randomUUID } = require('node:crypto');

const {
    getCacheClient
} = require('../database/redis/clients');

const {
    createLogger
} = require('../utils/logger');

const logger = createLogger('cache');

class CacheService {
    constructor() {
        this.pendingRequests = new Map();
    }

    getClient() {
        const client = getCacheClient();

        if (!client || client.status !== 'ready') {
            throw new Error('Redis cache is unavailable');
        }

        return client;
    }

    async get(key) {
        try {
            const value = await this.getClient().get(key);

            return value === null
                ? null
                : JSON.parse(value);

        } catch (error) {
            logger.warn(
                { key },
                'Cache read failed'
            );

            return null;
        }
    }

    async set(key, value, ttl = 300) {
        try {
            if (
                !Number.isSafeInteger(ttl) ||
                ttl <= 0
            ) {
                throw new Error('Invalid cache TTL');
            }

            await this.getClient().set(
                key,
                JSON.stringify(value),
                'EX',
                ttl
            );

            return true;

        } catch (error) {
            logger.warn(
                { key },
                'Cache write failed'
            );

            return false;
        }
    }

    async del(...keys) {
        if (!keys.length) {
            return 0;
        }

        try {
            return await this.getClient().del(...keys);

        } catch (error) {
            logger.warn('Cache deletion failed');

            return 0;
        }
    }

    async getVersion(namespace) {
        const client = this.getClient();

        const key = `cache-version:${namespace}`;

        let version = await client.get(key);

        if (!version) {
            await client.set(
                key,
                randomUUID(),
                'NX'
            );

            version = await client.get(key);
        }

        if (!version) {
            throw new Error(
                'Cache version is unavailable'
            );
        }

        return version;
    }

    async invalidate(namespace) {
        try {
            await this.getClient().set(
                `cache-version:${namespace}`,
                randomUUID()
            );

            return true;

        } catch (error) {
            logger.warn(
                { namespace },
                'Cache invalidation failed'
            );

            return false;
        }
    }

    async remember(key, ttl, loader) {
        const cached = await this.get(key);

        if (cached !== null) {
            return cached;
        }

        if (this.pendingRequests.has(key)) {
            return this.pendingRequests.get(key);
        }

        const task = (async () => {
            const data = await loader();

            if (data !== null && data !== undefined) {
                await this.set(
                    key,
                    data,
                    ttl
                );
            }

            return data;
        })();

        this.pendingRequests.set(key, task);

        try {
            return await task;

        } finally {
            this.pendingRequests.delete(key);
        }
    }

    async rememberVersioned(
        namespace,
        key,
        ttl,
        loader
    ) {
        let version;

        try {
            version = await this.getVersion(
                namespace
            );

        } catch {
            return loader();
        }

        return this.remember(
            `${namespace}:${version}:${key}`,
            ttl,
            loader
        );
    }
}

module.exports = new CacheService();