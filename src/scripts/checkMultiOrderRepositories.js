
'use strict';

const assert = require('node:assert/strict');

const {
    shipper,
    delivery
} = require('../repositories');

const {
    ShipperProfile
} = require('../models');

const USER_ID = '507f1f77bcf86cd799439011';

const STORE_ID = '507f1f77bcf86cd799439012';

const DELIVERY_ID = '507f1f77bcf86cd799439013';

const transaction = {
    session: {
        inTransaction: () => true
    }
};

async function main() {

    let passed = 0;

    function pass(name) {
        passed++;

        console.log(`[OK] ${name}`);
    }

    // ======================================
    // MODEL
    // ======================================

    assert.ok(
        ShipperProfile.schema.path(
            'activeDeliveryIds'
        )
    );

    assert.ok(
        ShipperProfile.schema.path(
            'maxActiveDeliveries'
        )
    );

    assert.equal(
        ShipperProfile.schema.path(
            'activeDeliveryId'
        ),
        undefined
    );

    pass('Multi-order model fields');

    // ======================================
    // TRANSACTION REQUIREMENT
    // ======================================

    await assert.rejects(
        shipper.claimActiveDelivery(
            USER_ID,
            STORE_ID,
            DELIVERY_ID
        ),
        /transaction/
    );

    pass('Transaction required');

    const originalUpdate = shipper.updateOne;

    const originalFind = delivery.findMany;

    shipper.updateOne = async (
        filter,
        update,
        options
    ) => ({
        filter,
        update,
        options
    });

    delivery.findMany = async (
        filter,
        options
    ) => ({
        filter,
        options
    });

    try {

        // ==================================
        // ACCEPT MULTIPLE ORDERS
        // ==================================

        const claim =
            await shipper.claimActiveDelivery(
                USER_ID,
                STORE_ID,
                DELIVERY_ID,
                transaction
            );

        assert.deepEqual(
            claim.filter.$expr,
            {
                $lt: [
                    {
                        $size: '$activeDeliveryIds'
                    },
                    '$maxActiveDeliveries'
                ]
            }
        );

        assert.equal(
            claim.update.$addToSet.activeDeliveryIds,
            DELIVERY_ID
        );

        assert.equal(
            claim.filter.activeDeliveryIds.$ne,
            DELIVERY_ID
        );

        assert.equal(
            claim.update.$set?.isAvailable,
            undefined
        );

        pass('Atomic multi-order claim');

        // ==================================
        // CLEAR ONE DELIVERY
        // ==================================

        const clear =
            await shipper.clearActiveDelivery(
                USER_ID,
                DELIVERY_ID,
                transaction
            );

        assert.equal(
            clear.update.$pull.activeDeliveryIds,
            DELIVERY_ID
        );

        assert.equal(
            clear.filter.activeDeliveryIds,
            DELIVERY_ID
        );

        pass('Clear only selected delivery');

        // ==================================
        // CHANGE CAPACITY
        // ==================================

        const capacity =
            await shipper.updateCapacity(
                USER_ID,
                8,
                transaction
            );

        assert.deepEqual(
            capacity.filter.$expr,
            {
                $lte: [
                    {
                        $size: '$activeDeliveryIds'
                    },
                    8
                ]
            }
        );

        assert.equal(
            capacity.update.$set.maxActiveDeliveries,
            8
        );

        pass('Atomic capacity update');

        // ==================================
        // INVALID CAPACITY
        // ==================================

        for (const limit of [0, -1, 21, 2.5]) {
            await assert.rejects(
                shipper.updateCapacity(
                    USER_ID,
                    limit,
                    transaction
                ),
                /Invalid maximum/
            );
        }

        pass('Invalid capacity rejected');

        // ==================================
        // CHANGE STORE
        // ==================================

        const changeStore =
            await shipper.changeStore(
                USER_ID,
                STORE_ID,
                transaction
            );

        assert.deepEqual(
            changeStore.filter.activeDeliveryIds,
            {
                $size: 0
            }
        );

        pass('Store change requires no active orders');

        // ==================================
        // OFFLINE PRESERVES ORDERS
        // ==================================

        const offline =
            await shipper.setOffline(USER_ID);

        assert.equal(
            offline.update.$set.isOnline,
            false
        );

        assert.equal(
            Object.hasOwn(
                offline.update.$set,
                'activeDeliveryIds'
            ),
            false
        );

        pass('Offline preserves delivery list');

        // ==================================
        // ACTIVE DELIVERY LIST
        // ==================================

        const active =
            await delivery.findActiveByShipperId(
                USER_ID
            );

        assert.equal(
            active.filter.shipperId,
            USER_ID
        );

        assert.equal(
            active.options.limit,
            20
        );

        pass('Active delivery list query');

        // ==================================
        // UNRESOLVED DELIVERY LIST
        // ==================================

        const unresolved =
            await delivery.findUnresolvedByShipperId(
                USER_ID
            );

        assert.ok(
            unresolved.filter.status.$in.includes(
                'FAILED'
            )
        );

        pass('Failed deliveries remain unresolved');

    } finally {

        shipper.updateOne = originalUpdate;

        delivery.findMany = originalFind;
    }

    console.log('\n================================');

    console.log(`Passed: ${passed}`);

    console.log(
        'MULTI-ORDER REPOSITORIES SUCCESSFUL'
    );

    console.log('================================');
}

main().catch(error => {
    console.error(error);

    process.exitCode = 1;
});
