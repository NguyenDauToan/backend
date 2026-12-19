
'use strict';

const mongoose = require('mongoose');

const { env } = require('../config');

const UNRESOLVED_STATUSES = [
    'ASSIGNED',
    'PICKED_UP',
    'IN_TRANSIT',
    'FAILED'
];

const DEFAULT_LIMIT = 5;
const HARD_LIMIT = 20;

async function dropIndexIfExists(
    collection,
    indexName
) {
    const indexes = await collection.indexes();

    const exists = indexes.some(
        index => index.name === indexName
    );

    if (!exists) {
        console.log(
            `[SKIP] Index not found: ${indexName}`
        );

        return;
    }

    await collection.dropIndex(indexName);

    console.log(
        `[OK] Dropped index: ${indexName}`
    );
}

async function main() {
    console.log(
        '\n===== MULTI-ORDER DELIVERY MIGRATION =====\n'
    );

    if (env.NODE_ENV !== 'development') {
        throw new Error(
            'This migration is restricted to development'
        );
    }

    await mongoose.connect(
        env.MONGODB_URI,
        {
            autoIndex: false,
            autoCreate: false
        }
    );

    const db = mongoose.connection.db;

    if (
        db.databaseName !== 'sales_db' ||
        mongoose.connection.port !== 27018
    ) {
        throw new Error(
            'Unexpected migration database'
        );
    }

    const profiles =
        db.collection('shipper_profiles');

    const deliveries =
        db.collection('deliveries');

    const session =
        await mongoose.startSession();

    let migrated = 0;

    try {
        await session.withTransaction(async () => {

            migrated = 0;

            const allProfiles = await profiles
                .find({}, { session })
                .toArray();

            const unresolved = await deliveries
                .find(
                    {
                        status: {
                            $in: UNRESOLVED_STATUSES
                        }
                    },
                    {
                        session,

                        projection: {
                            _id: 1,
                            shipperId: 1,
                            storeId: 1
                        }
                    }
                )
                .toArray();

            const profileMap = new Map(
                allProfiles.map(profile => [
                    String(profile.userId),
                    profile
                ])
            );

            const deliveryMap = new Map();

            for (const delivery of unresolved) {

                if (!delivery.shipperId) {
                    throw new Error(
                        `Delivery has no shipper: ${delivery._id}`
                    );
                }

                const userId =
                    String(delivery.shipperId);

                const profile =
                    profileMap.get(userId);

                if (!profile) {
                    throw new Error(
                        `Missing shipper profile: ${userId}`
                    );
                }

                if (
                    String(profile.storeId) !==
                    String(delivery.storeId)
                ) {
                    throw new Error(
                        `Store mismatch: ${delivery._id}`
                    );
                }

                if (!deliveryMap.has(userId)) {
                    deliveryMap.set(userId, []);
                }

                deliveryMap
                    .get(userId)
                    .push(delivery._id);
            }

            for (const profile of allProfiles) {

                const userId =
                    String(profile.userId);

                const activeDeliveryIds =
                    deliveryMap.get(userId) || [];

                const activeCount =
                    activeDeliveryIds.length;

                if (activeCount > HARD_LIMIT) {
                    throw new Error(
                        `Delivery limit exceeded: ${userId}`
                    );
                }

                // Do not silently discard old ownership.

                const previousIds = [
                    ...(profile.activeDeliveryIds || []),

                    ...(
                        profile.activeDeliveryId
                            ? [profile.activeDeliveryId]
                            : []
                    )
                ];

                const actualIds = new Set(
                    activeDeliveryIds.map(String)
                );

                for (const previousId of previousIds) {
                    if (!actualIds.has(String(previousId))) {
                        throw new Error(
                            `Unresolved ownership mismatch: ${previousId}`
                        );
                    }
                }

                const previousLimit =
                    profile.maxActiveDeliveries ??
                    DEFAULT_LIMIT;

                if (
                    !Number.isSafeInteger(previousLimit) ||
                    previousLimit < 1 ||
                    previousLimit > HARD_LIMIT
                ) {
                    throw new Error(
                        `Invalid delivery limit: ${userId}`
                    );
                }

                const maxActiveDeliveries = Math.max(
                    previousLimit,
                    activeCount
                );

                await profiles.updateOne(
                    {
                        _id: profile._id
                    },
                    {
                        $set: {
                            activeDeliveryIds,
                            maxActiveDeliveries,

                            isOnline: false,
                            isAvailable: false,

                            lastOfflineAt: new Date(),
                            updatedAt: new Date()
                        },

                        $unset: {
                            activeDeliveryId: ''
                        },

                        $inc: {
                            __v: 1
                        }
                    },
                    {
                        session
                    }
                );

                migrated++;
            }
        });

        console.log(
            `[OK] Migrated profiles: ${migrated}`
        );

    } finally {
        await session.endSession();
    }

    // ==========================================
    // REMOVE LEGACY INDEXES
    // ==========================================

    await dropIndexIfExists(
        profiles,
        'activeDeliveryId_1'
    );

    await dropIndexIfExists(
        deliveries,
        'unique_active_shipper_delivery'
    );

    // ==========================================
    // CREATE NEW INDEXES
    // ==========================================

    await profiles.createIndex(
        {
            activeDeliveryIds: 1
        },
        {
            name: 'unique_active_delivery_owner',
            unique: true,

            partialFilterExpression: {
                'activeDeliveryIds.0': {
                    $exists: true
                }
            }
        }
    );

    console.log(
        '[OK] Created active delivery owner index'
    );

    await deliveries.createIndex(
        {
            shipperId: 1,
            status: 1,
            createdAt: -1,
            _id: -1
        },
        {
            name: 'shipper_delivery_status_lookup'
        }
    );

    console.log(
        '[OK] Created shipper delivery lookup index'
    );

    const remainingLegacyFields =
        await profiles.countDocuments({
            activeDeliveryId: {
                $exists: true
            }
        });

    if (remainingLegacyFields !== 0) {
        throw new Error(
            'Legacy delivery fields still exist'
        );
    }

    console.log(
        '[OK] Legacy delivery fields removed'
    );

    console.log('\n================================');
    console.log('MULTI-ORDER MIGRATION SUCCESSFUL');
    console.log('================================');
}

main()
    .catch(error => {
        console.error(
            '\nMULTI-ORDER MIGRATION FAILED'
        );

        console.error(error);

        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
