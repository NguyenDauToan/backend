
'use strict';

const assert = require('node:assert/strict');

const mongoose = require('mongoose');

const middleware = require('../middleware/shipper');

const {
    User,
    ShipperProfile,
    Store,
    Delivery
} = require('../models');

const {
    ROLES,
    USER_STATUS,
    DELIVERY_STATUS
} = require('../constants');

// ==========================================
// TEST DATA
// ==========================================

const USER_ID =
    new mongoose.Types.ObjectId();

const PROFILE_ID =
    new mongoose.Types.ObjectId();

const STORE_ID =
    new mongoose.Types.ObjectId();

const OTHER_STORE_ID =
    new mongoose.Types.ObjectId();

const OTHER_USER_ID =
    new mongoose.Types.ObjectId();

const DELIVERY_IDS = Array.from(
    { length: 6 },
    () => new mongoose.Types.ObjectId()
);

let passed = 0;

function pass(name) {

    passed++;

    console.log(`[OK] ${name}`);
}

// ==========================================
// MOCK QUERY
// ==========================================

function mockQuery(result) {

    return {

        select() {
            return this;
        },

        lean() {
            return this;
        },

        exec: async () => result
    };
}

// ==========================================
// REQUEST FACTORY
// ==========================================

function createRequest(
    activeCount = 0,
    overrides = {}
) {

    return {

        user: {

            id: String(USER_ID),

            role: ROLES.SHIPPER,

            status: USER_STATUS.ACTIVE
        },

        params: {

            id: String(DELIVERY_IDS[0])
        },

        shipper: {

            _id: PROFILE_ID,

            userId: USER_ID,

            storeId: STORE_ID,

            isOnline: true,

            isAvailable: true,

            activeDeliveryIds:
                DELIVERY_IDS.slice(
                    0,
                    activeCount
                ),

            maxActiveDeliveries: 5,

            ...overrides
        }
    };
}

// ==========================================
// DELIVERY FACTORY
// ==========================================

function createDelivery(overrides = {}) {

    return {

        _id: DELIVERY_IDS[0],

        orderId:
            new mongoose.Types.ObjectId(),

        storeId: STORE_ID,

        shipperId: USER_ID,

        status:
            DELIVERY_STATUS.IN_TRANSIT,

        ...overrides
    };
}

// ==========================================
// MAIN TEST
// ==========================================

async function main() {

    console.log(
        '\n===== MULTI-ORDER SHIPPER MIDDLEWARE =====\n'
    );

    const originalUserFindOne =
        User.findOne;

    const originalProfileFindOne =
        ShipperProfile.findOne;

    const originalStoreFindOne =
        Store.findOne;

    const originalDeliveryFindOne =
        Delivery.findOne;

    try {

        // ==================================
        // MOCK DATABASE
        // ==================================

        User.findOne = () => mockQuery({

            _id: USER_ID,

            role: ROLES.SHIPPER,

            status: USER_STATUS.ACTIVE
        });

        ShipperProfile.findOne = () =>
            mockQuery(
                createRequest(3).shipper
            );

        Store.findOne = () => mockQuery({

            _id: STORE_ID,

            name: 'Test Store',

            storeCode: 'STORE001',

            isActive: true
        });

        // ==================================
        // PROFILE LOADING
        // ==================================

        const profileRequest = {

            user: {

                id: String(USER_ID),

                role: ROLES.SHIPPER
            }
        };

        await middleware.requireShipperProfile(
            profileRequest
        );

        assert.equal(
            profileRequest.shipper.activeDeliveryCount,
            3
        );

        assert.equal(
            profileRequest.shipper.remainingCapacity,
            2
        );

        pass('Load multi-order shipper profile');

        // ==================================
        // INVALID ROLE
        // ==================================

        await assert.rejects(

            middleware.requireShipperProfile({

                user: {

                    id: String(USER_ID),

                    role: ROLES.CUSTOMER
                }
            }),

            /Shipper access required/
        );

        pass('Non-shipper access rejected');

        // ==================================
        // CAPACITY FROM 0 TO 4
        // ==================================

        for (let count = 0; count < 5; count++) {

            const request =
                createRequest(count);

            await middleware
                .requireAvailableShipper(
                    request
                );

            assert.equal(
                request.shipper.remainingCapacity,
                5 - count
            );

            assert.equal(
                request.shipper.canAcceptDelivery,
                true
            );

            pass(
                `Accept delivery with ${count}/5 active orders`
            );
        }

        // ==================================
        // FULL CAPACITY
        // ==================================

        await assert.rejects(

            middleware.requireAvailableShipper(
                createRequest(5)
            ),

            /reached the delivery limit/
        );

        pass('Reject delivery at 5/5 capacity');

        // ==================================
        // OFFLINE
        // ==================================

        await assert.rejects(

            middleware.requireAvailableShipper(
                createRequest(2, {

                    isOnline: false,

                    isAvailable: false
                })
            ),

            /Shipper is offline/
        );

        pass('Offline shipper rejected');

        // ==================================
        // UNAVAILABLE
        // ==================================

        await assert.rejects(

            middleware.requireAvailableShipper(
                createRequest(2, {

                    isAvailable: false
                })
            ),

            /not accepting deliveries/
        );

        pass('Unavailable shipper rejected');

        // ==================================
        // INACTIVE STORE
        // ==================================

        Store.findOne = () =>
            mockQuery(null);

        await assert.rejects(

            middleware.requireAvailableShipper(
                createRequest(2)
            ),

            /store is not active/
        );

        pass('Inactive store rejected');

        Store.findOne = () => mockQuery({

            _id: STORE_ID,

            isActive: true
        });

        // ==================================
        // MULTIPLE ACTIVE DELIVERIES
        // ==================================

        for (let index = 0; index < 3; index++) {

            const request =
                createRequest(3);

            request.params.id =
                String(DELIVERY_IDS[index]);

            request.shipperDelivery =
                createDelivery({

                    _id: DELIVERY_IDS[index]
                });

            await middleware.requireActiveDelivery(
                request
            );

            pass(
                `Access active delivery ${index + 1}`
            );
        }

        // ==================================
        // DELIVERY NOT IN ACTIVE LIST
        // ==================================

        const missingRequest =
            createRequest(3);

        missingRequest.params.id =
            String(DELIVERY_IDS[5]);

        missingRequest.shipperDelivery =
            createDelivery({

                _id: DELIVERY_IDS[5]
            });

        await assert.rejects(

            middleware.requireActiveDelivery(
                missingRequest
            ),

            /not in the active delivery list/
        );

        pass('Reject unlisted delivery');

        // ==================================
        // OTHER SHIPPER DELIVERY
        // ==================================

        const otherOwnerRequest =
            createRequest(3);

        otherOwnerRequest.shipperDelivery =
            createDelivery({

                shipperId: OTHER_USER_ID
            });

        await assert.rejects(

            middleware.requireActiveDelivery(
                otherOwnerRequest
            ),

            /Delivery not found/
        );

        pass('Reject another shipper delivery');

        // ==================================
        // OTHER STORE DELIVERY
        // ==================================

        const otherStoreRequest =
            createRequest(3);

        otherStoreRequest.shipperDelivery =
            createDelivery({

                storeId: OTHER_STORE_ID
            });

        await assert.rejects(

            middleware.requireActiveDelivery(
                otherStoreRequest
            ),

            /another store/
        );

        pass('Reject active delivery store mismatch');

        // ==================================
        // COMPLETE WHILE FULL
        // ==================================

        const fullRequest =
            createRequest(5);

        fullRequest.shipperDelivery =
            createDelivery();

        await middleware.requireDeliveryInTransit(
            fullRequest
        );

        pass('Full shipper can process existing delivery');

        // ==================================
        // COMPLETE WHILE OFFLINE
        // ==================================

        const offlineRequest =
            createRequest(3, {

                isOnline: false,

                isAvailable: false
            });

        offlineRequest.shipperDelivery =
            createDelivery();

        await middleware.requireDeliveryInTransit(
            offlineRequest
        );

        pass('Offline shipper can process existing delivery');

        // ==================================
        // INVALID DELIVERY TRANSITION
        // ==================================

        const invalidStatusRequest =
            createRequest(3);

        invalidStatusRequest.shipperDelivery =
            createDelivery({

                status:
                    DELIVERY_STATUS.ASSIGNED
            });

        await assert.rejects(

            middleware.requireDeliveryInTransit(
                invalidStatusRequest
            ),

            /not in transit/
        );

        pass('Reject invalid delivery transition');

        // ==================================
        // AVAILABLE DELIVERY
        // ==================================

        const availableRequest =
            createRequest(3);

        availableRequest.params.id =
            String(DELIVERY_IDS[4]);

        Delivery.findOne = filter => {

            assert.equal(
                String(filter.storeId),
                String(STORE_ID)
            );

            return mockQuery(
                createDelivery({

                    _id: DELIVERY_IDS[4],

                    shipperId: null,

                    status:
                        DELIVERY_STATUS.AVAILABLE
                })
            );
        };

        await middleware.requireAvailableDelivery(
            availableRequest
        );

        pass('Available delivery can be accepted');

        // ==================================
        // ALREADY ASSIGNED
        // ==================================

        Delivery.findOne = () =>
            mockQuery(
                createDelivery({

                    _id: DELIVERY_IDS[4],

                    status:
                        DELIVERY_STATUS.ASSIGNED
                })
            );

        await assert.rejects(

            middleware.requireAvailableDelivery(
                availableRequest
            ),

            /no longer available/
        );

        pass('Already assigned delivery rejected');

        // ==================================
        // FAILED DELIVERY
        // ==================================

        Delivery.findOne = filter => {

            assert.equal(
                String(filter.shipperId),
                String(USER_ID)
            );

            return mockQuery(
                createDelivery({

                    status:
                        DELIVERY_STATUS.FAILED
                })
            );
        };

        const failedRequest =
            createRequest(3);

        await middleware.requireFailedDelivery(
            failedRequest
        );

        pass('Failed delivery remains owned');

        // ==================================
        // INVALID CAPACITY
        // ==================================

        await assert.rejects(

            middleware.requireAvailableShipper(
                createRequest(0, {

                    maxActiveDeliveries: 21
                })
            ),

            /Invalid shipper delivery capacity/
        );

        pass('Invalid capacity rejected');

        // ==================================
        // MISSING MIGRATION
        // ==================================

        await assert.rejects(

            middleware.requireAvailableShipper(
                createRequest(0, {

                    activeDeliveryIds: undefined
                })
            ),

            /migration is incomplete/
        );

        pass('Incomplete migration rejected');

        // ==================================
        // DUPLICATE ACTIVE DELIVERY
        // ==================================

        await assert.rejects(

            middleware.requireAvailableShipper(
                createRequest(0, {

                    activeDeliveryIds: [

                        DELIVERY_IDS[0],

                        DELIVERY_IDS[0]
                    ]
                })
            ),

            /Duplicate active delivery IDs/
        );

        pass('Duplicate active delivery rejected');

    } finally {

        User.findOne =
            originalUserFindOne;

        ShipperProfile.findOne =
            originalProfileFindOne;

        Store.findOne =
            originalStoreFindOne;

        Delivery.findOne =
            originalDeliveryFindOne;
    }

    console.log('\n================================');

    console.log(`Passed: ${passed}`);

    console.log(
        'MULTI-ORDER SHIPPER MIDDLEWARE SUCCESSFUL'
    );

    console.log('================================');
}

main().catch(error => {

    console.error(
        '\nSHIPPER MIDDLEWARE CHECK FAILED'
    );

    console.error(error);

    process.exitCode = 1;
});
