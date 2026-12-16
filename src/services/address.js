
'use strict';

const mongoose = require('mongoose');

const { Address } = require('../models');

const { ERROR_CODES } = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ConflictError
} = require('../errors');

const {
    toGeoJSONPoint,
    fromGeoJSONPoint,
    isValidCoordinates
} = require('../utils/geo');

const MAX_ADDRESSES = 20;

class AddressService {

    // ==========================
    // HELPERS
    // ==========================

    serialize(address) {
        const coordinates = fromGeoJSONPoint(
            address.location
        );

        return {
            id: String(address._id),

            recipientName: address.recipientName,

            phone: address.phone,

            province: address.province,

            district: address.district,

            ward: address.ward,

            addressDetail: address.addressDetail,

            formattedAddress:
                address.formattedAddress,

            googlePlaceId:
                address.googlePlaceId,

            coordinates,

            label: address.label,

            isDefault: address.isDefault,

            createdAt: address.createdAt,

            updatedAt: address.updatedAt
        };
    }

    buildLocation(coordinates) {
        if (
            !coordinates ||
            !isValidCoordinates(
                coordinates.latitude,
                coordinates.longitude
            )
        ) {
            throw new BadRequestError(
                'Tọa độ địa chỉ không hợp lệ',
                ERROR_CODES.INVALID_COORDINATES
            );
        }

        return toGeoJSONPoint(
            coordinates.latitude,
            coordinates.longitude
        );
    }

    async withTransaction(operation) {
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                return await mongoose.connection
                    .transaction(operation);

            } catch (error) {
                if (error.code !== 11000) {
                    throw error;
                }

                if (attempt === 3) {
                    throw new ConflictError(
                        'Địa chỉ vừa thay đổi. Vui lòng thử lại.'
                    );
                }
            }
        }
    }

    // ==========================
    // GET ALL ADDRESSES
    // ==========================

    async getAddresses(userId) {
        const addresses = await Address.find({
            userId
        })
            .sort({
                isDefault: -1,
                createdAt: -1,
                _id: -1
            })
            .limit(MAX_ADDRESSES)
            .lean()
            .exec();

        return addresses.map(
            address => this.serialize(address)
        );
    }

    // ==========================
    // GET ADDRESS BY ID
    // ==========================

    async getAddressById(
        userId,
        addressId,
        options = {}
    ) {
        const address = await Address.findOne({
            _id: addressId,
            userId
        })
            .session(options.session || null)
            .lean()
            .exec();

        if (!address) {
            throw new NotFoundError(
                'Không tìm thấy địa chỉ',
                ERROR_CODES.ADDRESS_NOT_FOUND
            );
        }

        return this.serialize(address);
    }

    // ==========================
    // GET DEFAULT ADDRESS
    // ==========================

    async getDefaultAddress(userId) {
        const address = await Address.findOne({
            userId,
            isDefault: true
        })
            .lean()
            .exec();

        return address
            ? this.serialize(address)
            : null;
    }

    // ==========================
    // CREATE ADDRESS
    // ==========================

    async createAddress(userId, data) {
        const location = this.buildLocation(
            data.coordinates
        );

        return this.withTransaction(
            async session => {
                // Serialize address mutations per user.
                const { User } = require('../models');

                const owner = await User.updateOne(
                    {
                        _id: userId,
                        deletedAt: null
                    },
                    {
                        $inc: { __v: 1 }
                    },
                    { session }
                );

                if (!owner.matchedCount) {
                    throw new NotFoundError(
                        'Không tìm thấy người dùng'
                    );
                }

                const count =
                    await Address.countDocuments({
                        userId
                    })
                        .session(session)
                        .exec();

                if (count >= MAX_ADDRESSES) {
                    throw new ConflictError(
                        'Bạn chỉ được lưu tối đa 20 địa chỉ'
                    );
                }

                const isDefault =
                    count === 0 ||
                    data.isDefault === true;

                if (isDefault) {
                    await Address.updateMany(
                        {
                            userId,
                            isDefault: true
                        },
                        {
                            $set: {
                                isDefault: false
                            }
                        },
                        { session }
                    );
                }

                const address = new Address({
                    userId,

                    recipientName:
                        data.recipientName,

                    phone: data.phone,

                    province: data.province,

                    district: data.district,

                    ward: data.ward,

                    addressDetail:
                        data.addressDetail,

                    formattedAddress:
                        data.formattedAddress,

                    googlePlaceId:
                        data.googlePlaceId,

                    location,

                    label: data.label || 'HOME',

                    isDefault
                });

                await address.save({ session });

                return this.serialize(address);
            }
        );
    }

    // ==========================
    // UPDATE ADDRESS
    // ==========================

    async updateAddress(
        userId,
        addressId,
        data
    ) {
        return this.withTransaction(
            async session => {
                const { User } = require('../models');

                await User.updateOne(
                    { _id: userId },
                    { $inc: { __v: 1 } },
                    { session }
                );

                const address = await Address.findOne({
                    _id: addressId,
                    userId
                })
                    .session(session)
                    .exec();

                if (!address) {
                    throw new NotFoundError(
                        'Không tìm thấy địa chỉ',
                        ERROR_CODES.ADDRESS_NOT_FOUND
                    );
                }

                const fields = [
                    'recipientName',
                    'phone',
                    'province',
                    'district',
                    'ward',
                    'addressDetail',
                    'formattedAddress',
                    'googlePlaceId',
                    'label'
                ];

                for (const field of fields) {
                    if (data[field] !== undefined) {
                        address[field] = data[field];
                    }
                }

                if (data.coordinates !== undefined) {
                    address.location =
                        this.buildLocation(
                            data.coordinates
                        );
                }

                if (data.isDefault === true) {
                    await Address.updateMany(
                        {
                            userId,

                            _id: { $ne: addressId },

                            isDefault: true
                        },
                        {
                            $set: {
                                isDefault: false
                            }
                        },
                        { session }
                    );

                    address.isDefault = true;
                }

                if (
                    data.isDefault === false &&
                    address.isDefault
                ) {
                    throw new BadRequestError(
                        'Vui lòng chọn địa chỉ mặc định khác'
                    );
                }

                await address.save({ session });

                return this.serialize(address);
            }
        );
    }

    // ==========================
    // SET DEFAULT ADDRESS
    // ==========================

    async setDefaultAddress(userId, addressId) {
        return this.updateAddress(
            userId,
            addressId,
            { isDefault: true }
        );
    }

    // ==========================
    // DELETE ADDRESS
    // ==========================

    async deleteAddress(userId, addressId) {
        return this.withTransaction(
            async session => {
                const { User } = require('../models');

                await User.updateOne(
                    { _id: userId },
                    { $inc: { __v: 1 } },
                    { session }
                );

                const address =
                    await Address.findOneAndDelete(
                        {
                            _id: addressId,
                            userId
                        },
                        { session }
                    );

                if (!address) {
                    throw new NotFoundError(
                        'Không tìm thấy địa chỉ',
                        ERROR_CODES.ADDRESS_NOT_FOUND
                    );
                }

                if (address.isDefault) {
                    const nextAddress =
                        await Address.findOne({
                            userId
                        })
                            .sort({
                                createdAt: -1,
                                _id: -1
                            })
                            .session(session)
                            .exec();

                    if (nextAddress) {
                        nextAddress.isDefault = true;

                        await nextAddress.save({
                            session
                        });
                    }
                }

                return {
                    deleted: true,

                    addressId: String(addressId)
                };
            }
        );
    }
}

module.exports = new AddressService();
