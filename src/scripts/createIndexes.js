const {
    connectMongoDB,
    disconnectMongoDB
} = require('../database/mongodb/connection');

const {
    loadModels,
    createIndexes
} = require('../database/mongodb/indexes');

async function main() {
    try {
        console.log('Starting MongoDB index creation...');

        const models = loadModels();

        console.log(`Loaded ${models.length} models`);

        await connectMongoDB();

        const result = await createIndexes();

        console.table(
            result.results.map(item => ({
                Model: item.model,
                Collection: item.collection,
                Status: item.status,
                Duration: `${item.durationMs} ms`,
                Error: item.error || ''
            }))
        );

        console.log({
            total: result.total,
            success: result.success,
            failed: result.failed
        });

        if (result.failed > 0) {
            process.exitCode = 1;
        }
    } catch (error) {
        console.error( 
            'Index creation failed:',
            error.message
        );

        process.exitCode = 1;
    } finally {
        await disconnectMongoDB();
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});