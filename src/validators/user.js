
'use strict';

const { z } = require('zod');

const {
    emailSchema,
    phoneSchema,
    passwordSchema,
    imageSchema,
    paginationSchema,
    nonEmptyPatch
} = require('./common');

const {
    ROLES,
    USER_STATUS,
    SHIPPER_VEHICLE_TYPES
} = require('../constants');

// ==========================================
// OBJECT ID
// ==========================================

const storeIdSchema = z.string()
    .trim()
    .regex(
        /^[a-fA-F0-9]{24}$/,
        'ID chi nhánh không hợp lệ'
    );

// ==========================================
// SHIPPER EMPLOYEE CODE
// ==========================================

const employeeCodeSchema = z.string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(50)
    .regex(
        /^[A-Z0-9_-]+$/,
        'Mã nhân viên không hợp lệ'
    );

// ==========================================
// SHIPPER VEHICLE TYPE
// ==========================================

const vehicleTypeSchema = z.enum(
    Object.values(SHIPPER_VEHICLE_TYPES)
);
const {
    SHIPPER_POLICY
} = require('../constants');
// ==========================================
// LICENSE PLATE
// ==========================================

const licensePlateSchema = z.string()
    .trim()
    .toUpperCase()
    .min(1)
    .max(20)
    .regex(
        /^[A-Z0-9.\- ]+$/,
        'Biển số xe không hợp lệ'
    );

// ==========================================
// UPDATE PROFILE
// ==========================================

const updateProfileSchema = nonEmptyPatch(

    z.object({

        fullName: z.string()
            .trim()
            .min(2)
            .max(100),

        avatar: imageSchema.nullable(),

        gender: z.enum([
            'MALE',
            'FEMALE',
            'OTHER'
        ]),

        dateOfBirth: z.string()
            .date()
            .refine(

                value =>
                    new Date(value) <= new Date(),

                'Ngày sinh không hợp lệ'
            )

    }).strict()
);

// ==========================================
// COMMON STAFF FIELDS
// ==========================================

const staffBaseSchema = z.object({

    fullName: z.string()
        .trim()
        .min(2)
        .max(100),

    email: emailSchema,

    phone: phoneSchema.optional(),

    password: passwordSchema

}).strict();

// ==========================================
// CREATE MANAGER
// ==========================================

const createManagerSchema =
    staffBaseSchema.extend({

        role: z.literal(
            ROLES.MANAGER
        )

    }).strict();

// ==========================================
// CREATE SUPPORT
// ==========================================

const createSupportSchema =
    staffBaseSchema.extend({

        role: z.literal(
            ROLES.SUPPORT
        )

    }).strict();

const maxActiveDeliveriesSchema = z
    .number()
    .int()
    .min(
        SHIPPER_POLICY.MIN_ACTIVE_DELIVERIES
    )
    .max(
        SHIPPER_POLICY.MAX_ACTIVE_DELIVERIES
    );
// ==========================================
// CREATE SHIPPER
// ==========================================

const createShipperSchema =
    staffBaseSchema.extend({

        role: z.literal(
            ROLES.SHIPPER
        ),
        maxActiveDeliveries:
            maxActiveDeliveriesSchema.default(
                SHIPPER_POLICY.DEFAULT_MAX_ACTIVE_DELIVERIES
            ),
        employeeCode:
            employeeCodeSchema,

        storeId:
            storeIdSchema,

        vehicleType:
            vehicleTypeSchema.default(
                SHIPPER_VEHICLE_TYPES.MOTORBIKE
            ),

        licensePlate:
            licensePlateSchema
                .nullable()
                .optional(),

        note: z.string()
            .trim()
            .max(500)
            .nullable()
            .optional()

    }).strict();
const updateShipperCapacitySchema = z.object({
    maxActiveDeliveries:
        maxActiveDeliveriesSchema
}).strict();
// ==========================================
// CREATE STAFF
// ==========================================

const createStaffSchema =
    z.discriminatedUnion(

        'role',

        [
            createManagerSchema,

            createSupportSchema,

            createShipperSchema
        ]
    );

// ==========================================
// UPDATE USER STATUS
// ==========================================

const updateUserStatusSchema = z.object({

    status: z.enum(
        Object.values(USER_STATUS)
    )

}).strict();

// ==========================================
// USER LIST QUERY
// ==========================================

const userListQuerySchema =
    paginationSchema.extend({

        search: z.string()
            .trim()
            .max(100)
            .optional(),

        role: z.enum(
            Object.values(ROLES)
        ).optional(),

        status: z.enum(
            Object.values(USER_STATUS)
        ).optional(),

        sortBy: z.enum([

            'createdAt',

            'fullName',

            'lastLoginAt'

        ]).default('createdAt')

    }).strict();

// ==========================================
// EXPORTS
// ==========================================

module.exports = {

    storeIdSchema,

    employeeCodeSchema,

    vehicleTypeSchema,

    licensePlateSchema,

    updateProfileSchema,

    createManagerSchema,

    createSupportSchema,

    createShipperSchema,

    createStaffSchema,

    updateUserStatusSchema,

    userListQuerySchema,
    
    maxActiveDeliveriesSchema,

    updateShipperCapacitySchema,
};
