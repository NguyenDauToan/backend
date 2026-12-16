const mongoose = require('mongoose');
const pino = require('pino');

const loggerConfig = require('../../config/logger');

const {
    isMongoConnected
} = require('./connection');

const logger = pino(loggerConfig).child({
    module: 'mongodb-indexes'
});

function loadModels() {
    require('../../models');

    return Object.values(mongoose.models);
}

async function createIndexes() {
    if (!isMongoConnected()) {
        throw new Error('MongoDB is not connected');
    }

    const models = loadModels();

    if (models.length === 0) {
        throw new Error('No MongoDB models loaded');
    }

    const results = [];

    for (const model of models) {
        const startTime = Date.now();

        try {
            await model.createCollection();

            await model.createIndexes();

            const result = {
                model: model.modelName,
                collection: model.collection.name,
                status: 'SUCCESS',
                durationMs: Date.now() - startTime
            };

            results.push(result);

            logger.info(
                result,
                'Indexes created'
            );
        } catch (error) {
            const result = {
                model: model.modelName,
                collection: model.collection.name,
                status: 'FAILED',
                error: error.message,
                durationMs: Date.now() - startTime
            };

            results.push(result);

            logger.error(
                result,
                'Failed to create indexes'
            );
        }
    }

    const success = results.filter(
        item => item.status === 'SUCCESS'
    ).length;

    const failed = results.length - success;

    return {
        total: results.length,
        success,
        failed,
        results
    };
}

async function getIndexes() {
    if (!isMongoConnected()) {
        throw new Error('MongoDB is not connected');
    }

    const models = loadModels();

    const results = [];

    for (const model of models) {
        try {
            const indexes = await model.listIndexes();

            results.push({
                model: model.modelName,
                collection: model.collection.name,
                total: indexes.length,
                indexes: indexes.map(index => ({
                    name: index.name,
                    key: index.key,
                    unique: index.unique || false,
                    sparse: index.sparse || false,
                    expireAfterSeconds:
                        index.expireAfterSeconds
                }))
            });
        } catch (error) {
            results.push({
                model: model.modelName,
                collection: model.collection.name,
                error: error.message
            });
        }
    }

    return results;
}

async function checkIndexChanges() {
    if (!isMongoConnected()) {
        throw new Error('MongoDB is not connected');
    }

    const models = loadModels();

    const results = [];

    for (const model of models) {
        try {
            const diff = await model.diffIndexes();

            results.push({
                model: model.modelName,
                toCreate: diff.toCreate,
                toDrop: diff.toDrop
            });
        } catch (error) {
            results.push({
                model: model.modelName,
                error: error.message
            });
        }
    }

    return results;
}

module.exports = {
    loadModels,
    createIndexes,
    getIndexes,
    checkIndexChanges
};