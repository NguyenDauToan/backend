
'use strict';

const mongoose = require('mongoose');

const {
    connectMongoDB,
    disconnectMongoDB
} = require('../database/mongodb/connection');

const {
    User,
    RefreshToken
} = require('../models');

const {
    ROLES,
    USER_STATUS
} = require('../constants');

const {
    hashPassword,
    verifyPassword,
    validatePassword
} = require('../utils/password');

const {
    normalizeEmail
} = require('../utils/sanitize');

async function main() {
    const email = normalizeEmail(
        process.env.SEED_MANAGER_EMAIL || ''
    );

    const password = process.env.SEED_MANAGER_PASSWORD;

    if (!email || !password) {
        throw new Error(
            'SEED_MANAGER_EMAIL and SEED_MANAGER_PASSWORD are required'
        );
    }

    // Validate password policy
    const validation = validatePassword(password);

    if (
        validation === false ||
        validation?.valid === false ||
        validation?.isValid === false
    ) {
        throw new Error(
            'Password does not meet security requirements'
        );
    }

    // Hash password before opening transaction
    const passwordHash = await hashPassword(password);

    // Verify password utility consistency
    const hashVerified = await verifyPassword(
        password,
        passwordHash
    );

    if (!hashVerified) {
        throw new Error(
            'Password hash verification failed. Check password utility.'
        );
    }

    await connectMongoDB();

    console.log('[OK] MongoDB connected');

    console.log({
        host: mongoose.connection.host,
        port: mongoose.connection.port,
        database: mongoose.connection.name
    });

    // Protect against connecting to the wrong database
    if (
        mongoose.connection.port !== 27018 ||
        mongoose.connection.name !== 'sales_db'
    ) {
        throw new Error(
            'Unexpected database connection. Reset aborted.'
        );
    }


    const session = await mongoose.startSession();

    let result;

    try {
        await session.withTransaction(async () => {
            const manager = await User.findOne({
                email,
                role: ROLES.MANAGER,
                status: USER_STATUS.ACTIVE,
                authProviders: 'LOCAL',
                deletedAt: null
            })
                .select('+passwordHash +googleId')
                .session(session)
                .exec();

            if (!manager) {
                throw new Error(
                    'Active local Manager account not found'
                );
            }

            const now = new Date();

            // Update Manager document
            manager.passwordHash = passwordHash;
            manager.passwordChangedAt = now;

            await manager.save({
                session,
                validateBeforeSave: true
            });

            // Revoke existing sessions
            const revoked = await RefreshToken.updateMany(
                {
                    userId: manager._id,
                    revokedAt: null
                },
                {
                    $set: {
                        revokedAt: now
                    }
                },
                {
                    session
                }
            );

            result = {
                userId: String(manager._id),
                fullName: manager.fullName,
                email: manager.email,
                role: manager.role,
                status: manager.status,
                revokedSessions: revoked.modifiedCount,
                passwordChangedAt: now
            };
        });

    } finally {
        await session.endSession();
    }


    // Verify password after transaction commit
    const manager = await User.findById(result.userId)
        .select('+passwordHash')
        .exec();

    const passwordMatched = Boolean(
        manager?.passwordHash &&
        await verifyPassword(
            password,
            manager.passwordHash
        )
    );

    if (!passwordMatched) {
        throw new Error(
            'Post-reset password verification failed'
        );
    }

    console.log('\n===== RESET MANAGER RESULT =====');

    console.log({
        ...result,
        passwordMatched
    });

    console.log('\n[OK] Manager password updated');
    console.log('[OK] Existing sessions revoked');
    console.log('[OK] Password verification passed');

    console.log('\nRESET MANAGER SUCCESSFUL');
}

main()
    .catch(error => {
        console.error('\nRESET MANAGER FAILED');

        console.error({
            name: error.name,
            code: error.code,
            message: error.message
        });

        process.exitCode = 1;
    })
    .finally(async () => {
        await disconnectMongoDB();
    });
