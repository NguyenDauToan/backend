const {
    initializeDatabase,
    checkDatabaseHealth,
    shutdownDatabase
} = require('../database');

async function main() {
    try {
        console.log('Checking database connections...');

        await initializeDatabase();

        const health = await checkDatabaseHealth();

        console.log('\nDatabase health result:');

        console.log(
            JSON.stringify(health, null, 4)
        );

        if (health.status !== 'UP') {
            process.exitCode = 1;
        } else {
            console.log(
                '\nAll database connections are ready.'
            );
        }
    } catch (error) {
        console.error(
            '\nDatabase check failed:',
            error.message
        );

        process.exitCode = 1;
    } finally {
        await shutdownDatabase();
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});