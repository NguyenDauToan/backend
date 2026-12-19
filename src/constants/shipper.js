
'use strict';

// ==========================================
// SHIPPER AVAILABILITY
// ==========================================

const SHIPPER_AVAILABILITY = Object.freeze({
    OFFLINE: 'OFFLINE',
    AVAILABLE: 'AVAILABLE',
    UNAVAILABLE: 'UNAVAILABLE',
    DELIVERING: 'DELIVERING'
});

// ==========================================
// VEHICLE TYPES
// ==========================================

const SHIPPER_VEHICLE_TYPES = Object.freeze({
    MOTORBIKE: 'MOTORBIKE',
    BICYCLE: 'BICYCLE',
    CAR: 'CAR',
    OTHER: 'OTHER'
});

// ==========================================
// DELIVERY FAILURE REASONS
// ==========================================

const DELIVERY_FAILURE_REASONS = Object.freeze({
    CUSTOMER_UNREACHABLE:
        'CUSTOMER_UNREACHABLE',

    CUSTOMER_REJECTED:
        'CUSTOMER_REJECTED',

    INVALID_ADDRESS:
        'INVALID_ADDRESS',

    VEHICLE_PROBLEM:
        'VEHICLE_PROBLEM',

    WEATHER_CONDITION:
        'WEATHER_CONDITION',

    OTHER: 'OTHER'
});

// ==========================================
// SHIPPER POLICY
// ==========================================

const SHIPPER_POLICY = Object.freeze({

    MIN_ACTIVE_DELIVERIES: 1,

    DEFAULT_MAX_ACTIVE_DELIVERIES: 5,

    MAX_ACTIVE_DELIVERIES: 20,

    SAME_STORE_ONLY: true,

    ALLOW_RELEASE_BEFORE_PICKUP: true,

    ALLOW_RELEASE_AFTER_PICKUP: false,

    AVAILABLE_ORDERS_DEFAULT_LIMIT: 20,

    AVAILABLE_ORDERS_MAX_LIMIT: 50,

    HISTORY_DEFAULT_LIMIT: 20,

    HISTORY_MAX_LIMIT: 100,

    HEARTBEAT_INTERVAL_MS: 30000,

    PRESENCE_TTL_SECONDS: 90,

    REQUIRE_ACTIVE_ACCOUNT: true,

    REQUIRE_ONLINE_TO_ACCEPT: true,

    REQUIRE_DELIVERY_PROOF: false
});

// ==========================================
// GPS TRACKING POLICY
// ==========================================

const SHIPPER_GPS_POLICY = Object.freeze({

    UPDATE_INTERVAL_MS: 5000,

    MIN_UPDATE_INTERVAL_MS: 3000,

    MIN_MOVEMENT_METERS: 10,

    MAX_ACCURACY_METERS: 100,

    MONGODB_SYNC_INTERVAL_MS: 30000,

    LOCATION_TTL_SECONDS: 120,

    MAX_EVENT_AGE_MS: 30000,

    MAX_FUTURE_CLOCK_SKEW_MS: 5000
});

// ==========================================
// RATE LIMIT POLICY
// ==========================================

const SHIPPER_RATE_LIMIT = Object.freeze({

    AVAILABLE_ORDERS: Object.freeze({
        max: 60,
        timeWindow: 60000
    }),

    ACCEPT_DELIVERY: Object.freeze({
        max: 15,
        timeWindow: 60000
    }),

    UPDATE_STATUS: Object.freeze({
        max: 30,
        timeWindow: 60000
    }),

    UPDATE_LOCATION: Object.freeze({
        max: 30,
        timeWindow: 60000
    }),

    HEARTBEAT: Object.freeze({
        max: 10,
        timeWindow: 60000
    }),

    UPDATE_AVAILABILITY: Object.freeze({
        max: 10,
        timeWindow: 60000
    })
});

// ==========================================
// AUDIT ACTIONS
// ==========================================

const SHIPPER_AUDIT_ACTIONS = Object.freeze({

    CREATED: 'SHIPPER_CREATED',

    UPDATED: 'SHIPPER_UPDATED',

    BLOCKED: 'SHIPPER_BLOCKED',

    STORE_CHANGED: 'SHIPPER_STORE_CHANGED',

    DELIVERY_ACCEPTED: 'DELIVERY_ACCEPTED',

    DELIVERY_RELEASED: 'DELIVERY_RELEASED',

    DELIVERY_REVOKED: 'DELIVERY_REVOKED',

    DELIVERY_PICKED_UP: 'DELIVERY_PICKED_UP',

    DELIVERY_STARTED: 'DELIVERY_STARTED',

    DELIVERY_COMPLETED: 'DELIVERY_COMPLETED',

    DELIVERY_FAILED: 'DELIVERY_FAILED',

    COD_REPORTED: 'COD_REPORTED',

    COD_RECONCILED: 'COD_RECONCILED',
    
    PROFILE_UPDATED:
        'SHIPPER_PROFILE_UPDATED',

    CAPACITY_UPDATED:
        'SHIPPER_CAPACITY_UPDATED',

    STORE_CHANGED:
        'SHIPPER_STORE_CHANGED',
});

module.exports = {

    SHIPPER_AVAILABILITY,

    SHIPPER_VEHICLE_TYPES,

    DELIVERY_FAILURE_REASONS,

    SHIPPER_POLICY,

    SHIPPER_GPS_POLICY,

    SHIPPER_RATE_LIMIT,

    SHIPPER_AUDIT_ACTIONS
};
