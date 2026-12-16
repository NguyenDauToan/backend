'use strict';

const BaseRepository = require('./base');

const {
    User
} = require('../models');

const {
    ROLES,
    USER_STATUS
} = require('../constants');

const {
    escapeRegex
} = require('../utils/sanitize');

const PUBLIC_FIELDS = [
    '_id',
    'fullName',
    'email',
    'phone',
    'avatar',
    'gender',
    'dateOfBirth',
    'role',
    'status',
    'authProviders',
    'isEmailVerified',
    'isPhoneVerified',
    'lastLoginAt',
    'createdAt',
    'updatedAt'
].join(' ');

class UserRepository extends BaseRepository {
    constructor() {
        super(User);
    }

    async findActiveById(id, options = {}) {
        return this.findOne(
            {
                _id: id,
                deletedAt: null,
                status: USER_STATUS.ACTIVE
            },
            {
                ...options,
                select: PUBLIC_FIELDS
            }
        );
    }

    async findProfileById(id, options = {}) {
        return this.findOne(
            {
                _id: id,
                deletedAt: null
            },
            {
                ...options,
                select: PUBLIC_FIELDS
            }
        );
    }

    async findByEmail(email, options = {}) {
        return this.findOne(
            {
                email: email.trim().toLowerCase()
            },
            {
                ...options,
                select: PUBLIC_FIELDS
            }
        );
    }

    async findByPhone(phone, options = {}) {
        return this.findOne(
            { phone },
            {
                ...options,
                select: PUBLIC_FIELDS
            }
        );
    }

    async emailExists(email, options = {}) {
        return this.exists(
            {
                email: email.trim().toLowerCase()
            },
            options
        );
    }

    async phoneExists(phone, options = {}) {
        return this.exists(
            { phone },
            options
        );
    }

    async updateProfile(userId, data, options = {}) {
        const allowedFields = [
            'fullName',
            'avatar',
            'gender',
            'dateOfBirth'
        ];

        const update = {};

        for (const field of allowedFields) {
            if (
                Object.prototype.hasOwnProperty.call(
                    data,
                    field
                )
            ) {
                update[field] = data[field];
            }
        }

        if (Object.keys(update).length === 0) {
            throw new Error(
                'No profile fields to update'
            );
        }

        return this.updateOne(
            {
                _id: userId,
                deletedAt: null,
                status: USER_STATUS.ACTIVE
            },
            {
                $set: update
            },
            {
                ...options,
                select: PUBLIC_FIELDS
            }
        );
    }

    async updateStatus(userId, status, options = {}) {
        return this.updateOne(
            {
                _id: userId,
                deletedAt: null
            },
            {
                $set: { status }
            },
            {
                ...options,
                select: PUBLIC_FIELDS
            }
        );
    }

    async updateLastLogin(userId, options = {}) {
        return this.updateOne(
            {
                _id: userId,
                deletedAt: null,
                status: USER_STATUS.ACTIVE
            },
            {
                $set: {
                    lastLoginAt: new Date()
                }
            },
            {
                ...options,
                select: '_id lastLoginAt'
            }
        );
    }

    async softDelete(userId, options = {}) {
        return this.updateOne(
            {
                _id: userId,
                deletedAt: null
            },
            {
                $set: {
                    deletedAt: new Date(),

                    status: USER_STATUS.INACTIVE
                }
            },
            {
                ...options,
                select: '_id status deletedAt'
            }
        );
    }

    async findUsers(query = {}, options = {}) {
        const {
            page = 1,
            limit = 20,
            search,
            role,
            status,
            sortBy = 'createdAt',
            sortOrder = 'desc'
        } = query;

        const filter = {
            deletedAt: null
        };

        if (role) {
            filter.role = role;
        }

        if (status) {
            filter.status = status;
        }

        if (search?.trim()) {
            const keyword = escapeRegex(
                search.trim().slice(0, 100)
            );

            filter.$or = [
                {
                    fullName: {
                        $regex: keyword,
                        $options: 'i'
                    }
                },
                {
                    email: {
                        $regex: keyword,
                        $options: 'i'
                    }
                },
                {
                    phone: {
                        $regex: `^${keyword}`
                    }
                }
            ];
        }

        const allowedSortFields = [
            'createdAt',
            'fullName',
            'lastLoginAt'
        ];

        const field = allowedSortFields.includes(
            sortBy
        ) ? sortBy : 'createdAt';

        const direction = sortOrder === 'asc'
            ? 1
            : -1;

        return this.paginate(
            filter,
            {
                ...options,
                page,
                limit,

                sort: {
                    [field]: direction,
                    _id: direction
                },

                select: PUBLIC_FIELDS
            }
        );
    }

    async countCustomers(options = {}) {
        return this.count(
            {
                role: ROLES.CUSTOMER,
                deletedAt: null
            },
            options
        );
    }

    async countActiveCustomers(options = {}) {
        return this.count(
            {
                role: ROLES.CUSTOMER,
                status: USER_STATUS.ACTIVE,
                deletedAt: null
            },
            options
        );
    }
}

module.exports = new UserRepository();