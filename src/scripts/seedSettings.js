
'use strict';

const database = require('../database');

const settingService = require(
    '../services/setting'
);

async function main() {
    try {
        // Initialize MongoDB and Redis
        await database.initializeDatabase();

        console.log('Database initialized');

        // Seed default settings
        const result =
            await settingService.initializeDefaults();

        console.log({
            status: 'SUCCESS',

            ...result
        });

    } finally {
        // Close MongoDB and Redis connections
        await database.shutdownDatabase();
    }
}

main().catch(error => {
    console.error('Seed settings failed:', error);

    process.exitCode = 1;
});
