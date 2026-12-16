'use strict';

const BaseRepository = require('./base');

const {
    Address
} = require('../models');

class AddressRepository extends BaseRepository {
    constructor() {
        super(Address);
    }

    async findByUserId(userId, options = {}) {
        return this.findMany(
            { userId },
            {
                ...options,

                limit: options.limit ?? 100,

                sort: {
                    isDefault: -1,
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    async findUserAddress(
        addressId,
        userId,
        options = {}
    ) {
        return this.findOne(
            {
                _id: addressId,
                userId
            },
            options
        );
    }

    async findDefaultAddress(
        userId,
        options = {}
    ) {
        return this.findOne(
            {
                userId,
                isDefault: true
            },
            options
        );
    }

    async createAddress(
        userId,
        data,
        options = {}
    ) {
        return this.create(
            {
                recipientName: data.recipientName,

                phone: data.phone,

                province: data.province,

                district: data.district,

                ward: data.ward,

                addressDetail: data.addressDetail,

                formattedAddress:
                    data.formattedAddress,

                googlePlaceId: data.googlePlaceId,

                location: data.location,

                label: data.label,

                userId,

                isDefault: false
            },
            options
        );
    }

    async updateAddress(
        addressId,
        userId,
        data,
        options = {}
    ) {
        const allowedFields = [
            'recipientName',
            'phone',
            'province',
            'district',
            'ward',
            'addressDetail',
            'formattedAddress',
            'googlePlaceId',
            'location',
            'label'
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
                'No address fields to update'
            );
        }

        return this.updateOne(
            {
                _id: addressId,
                userId
            },
            {
                $set: update
            },
            options
        );
    }

    async clearDefaultAddress(
        userId,
        options = {}
    ) {
        return this.updateMany(
            {
                userId,
                isDefault: true
            },
            {
                $set: {
                    isDefault: false
                }
            },
            options
        );
    }

    async setDefaultAddress(
        addressId,
        userId,
        options = {}
    ) {
        return this.updateOne(
            {
                _id: addressId,
                userId
            },
            {
                $set: {
                    isDefault: true
                }
            },
            options
        );
    }

    async deleteAddress(
        addressId,
        userId,
        options = {}
    ) {
        return this.deleteOne(
            {
                _id: addressId,
                userId
            },
            options
        );
    }

    async countUserAddresses(
        userId,
        options = {}
    ) {
        return this.count(
            { userId },
            options
        );
    }

    async findLatestAddress(
        userId,
        options = {}
    ) {
        return this.findOne(
            { userId },
            {
                ...options,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }
}

module.exports = new AddressRepository();