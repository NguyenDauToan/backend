
'use strict';

const mongoose = require('mongoose');

const {
    connectMongoDB,
    disconnectMongoDB
} = require('../database/mongodb/connection');

const {
    User
} = require('../models');

const {
    ROLES,
    USER_STATUS
} = require('../constants');

const {
    hashPassword,
    validatePassword
} = require('../utils/password');

const {
    normalizeEmail
} = require('../utils/sanitize');

// ==========================================
// MANAGER CONFIGURATION
// ==========================================

const managerConfig = {

    fullName: 'System Manager',

    email: normalizeEmail(
        process.env.SEED_MANAGER_EMAIL || ''
    ),

    password:
        process.env.SEED_MANAGER_PASSWORD || ''
};

// ==========================================
// SEED MANAGER
// ==========================================

async function main() {

    console.log(
        '\n===== SEED MANAGER =====\n'
    );

    try {

        // ==================================
        // VALIDATE CONFIGURATION
        // ==================================

        if (
            !managerConfig.email ||
            !managerConfig.password
        ) {

            throw new Error(
                'Missing SEED_MANAGER_EMAIL or SEED_MANAGER_PASSWORD'
            );
        }

        if (
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                managerConfig.email
            )
        ) {

            throw new Error(
                'Invalid Manager email'
            );
        }

        const validation = validatePassword(
            managerConfig.password
        );

        if (
            validation === false ||
            validation?.valid === false ||
            validation?.isValid === false
        ) {

            throw new Error(
                'Manager password does not meet security requirements'
            );
        }

        // ==================================
        // CONNECT DATABASE
        // ==================================

        await connectMongoDB();

        console.log(
            '[OK] MongoDB connected'
        );

        console.log(
            `Database: ${mongoose.connection.name}`
        );

        // ==================================
        // CHECK EXISTING ACCOUNT
        // ==================================

        const existingUser = await User.findOne({

            email: managerConfig.email

        }).lean().exec();

        if (existingUser) {

            if (
                existingUser.role !== ROLES.MANAGER
            ) {

                throw new Error(
                    'Email already belongs to another role'
                );
            }

            console.log(
                '[SKIP] Manager account already exists'
            );

            console.log({

                id: String(existingUser._id),

                email: existingUser.email,

                role: existingUser.role,

                status: existingUser.status
            });

            return;
        }

        // ==================================
        // CHECK EXISTING MANAGER
        // ==================================

        const existingManager = await User.exists({

            role: ROLES.MANAGER
        });

        if (existingManager) {

            throw new Error(
                'A Manager already exists. Use the staff management API.'
            );
        }

        // ==================================
        // HASH PASSWORD
        // ==================================

        const passwordHash = await hashPassword(

            managerConfig.password
        );

        console.log(
            '[OK] Password hashed'
        );

        // ==================================
        // CREATE MANAGER
        // ==================================

        const manager = await User.create({

            fullName:
                managerConfig.fullName,

            email:
                managerConfig.email,

            passwordHash,

            authProviders: [
                'LOCAL'
            ],

            role:
                ROLES.MANAGER,

            status:
                USER_STATUS.ACTIVE,

            isEmailVerified: false,

            isPhoneVerified: false,

            deletedAt: null
        });

        console.log(
            '[OK] Manager account created'
        );

        // ==================================
        // SAFE OUTPUT
        // ==================================

        console.log({

            id: String(manager._id),

            fullName: manager.fullName,

            email: manager.email,

            role: manager.role,

            status: manager.status,

            authProviders: manager.authProviders
        });

        console.log(
            '\nSEED MANAGER SUCCESSFUL\n'
        );

    } finally {

        if (mongoose.connection.readyState !== 0) {

            await disconnectMongoDB();
        }
    }
}

main().catch(error => {

    console.error(
        '\nSEED MANAGER FAILED'
    );

    console.error(error.message);

    process.exitCode = 1;
});
