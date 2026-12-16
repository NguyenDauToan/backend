'use strict';

const BaseRepository = require('./base');

const {
    Voucher,
    VoucherUsage
} = require('../models');

const {
    VOUCHER_USAGE_STATUS
} = require('../constants');

class VoucherRepository extends BaseRepository {
    constructor() {
        super(Voucher);
    }

    async findByCode(
        code,
        options = {}
    ) {
        return this.findOne(
            {
                code: code.trim().toUpperCase()
            },
            options
        );
    }

    async findActiveByCode(
        code,
        options = {}
    ) {
        const now = new Date();

        return this.findOne(
            {
                code: code.trim().toUpperCase(),

                isActive: true,

                startAt: {
                    $lte: now
                },

                endAt: {
                    $gt: now
                }
            },
            options
        );
    }

    async findAvailableVouchers(
        options = {}
    ) {
        const now = new Date();

        return this.findMany(
            {
                isActive: true,

                startAt: {
                    $lte: now
                },

                endAt: {
                    $gt: now
                },

                $or: [
                    {
                        usageLimit: null
                    },
                    {
                        $expr: {
                            $lt: [
                                '$usedCount',
                                '$usageLimit'
                            ]
                        }
                    }
                ]
            },
            {
                ...options,

                limit: options.limit ?? 100,

                sort: {
                    endAt: 1,
                    _id: 1
                }
            }
        );
    }

    async codeExists(
        code,
        options = {}
    ) {
        return this.exists(
            {
                code: code.trim().toUpperCase()
            },
            options
        );
    }

    async countUserUsage(
        voucherId,
        userId,
        options = {}
    ) {
        return VoucherUsage.countDocuments({
            voucherId,

            userId,

            status: {
                $in: [
                    VOUCHER_USAGE_STATUS.RESERVED,

                    VOUCHER_USAGE_STATUS.USED
                ]
            }
        })
            .session(options.session || null)
            .exec();
    }

    async reserveVoucher(
        voucherId,
        options = {}
    ) {
        const now = new Date();

        return Voucher.findOneAndUpdate(
            {
                _id: voucherId,

                isActive: true,

                startAt: {
                    $lte: now
                },

                endAt: {
                    $gt: now
                },

                $or: [
                    {
                        usageLimit: null
                    },
                    {
                        $expr: {
                            $lt: [
                                '$usedCount',
                                '$usageLimit'
                            ]
                        }
                    }
                ]
            },
            {
                $inc: {
                    usedCount: 1
                }
            },
            {
                new: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async releaseVoucher(
        voucherId,
        options = {}
    ) {
        return Voucher.findOneAndUpdate(
            {
                _id: voucherId,

                usedCount: {
                    $gt: 0
                }
            },
            {
                $inc: {
                    usedCount: -1
                }
            },
            {
                new: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async createUsage(
        data,
        options = {}
    ) {
        const usage = new VoucherUsage({
            voucherId: data.voucherId,

            userId: data.userId,

            orderId: data.orderId,

            discountAmount: data.discountAmount,

            status:
                VOUCHER_USAGE_STATUS.RESERVED
        });

        return usage.save({
            session: options.session
        });
    }

    async findUsageByOrder(
        voucherId,
        orderId,
        options = {}
    ) {
        return VoucherUsage.findOne({
            voucherId,
            orderId
        })
            .session(options.session || null)
            .lean()
            .exec();
    }

    async markUsageUsed(
        voucherId,
        orderId,
        options = {}
    ) {
        return VoucherUsage.findOneAndUpdate(
            {
                voucherId,

                orderId,

                status:
                    VOUCHER_USAGE_STATUS.RESERVED
            },
            {
                $set: {
                    status:
                        VOUCHER_USAGE_STATUS.USED,

                    usedAt: new Date()
                }
            },
            {
                new: true,

                runValidators: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async cancelUsage(
        voucherId,
        orderId,
        options = {}
    ) {
        return VoucherUsage.findOneAndUpdate(
            {
                voucherId,

                orderId,

                status:
                    VOUCHER_USAGE_STATUS.RESERVED
            },
            {
                $set: {
                    status:
                        VOUCHER_USAGE_STATUS.CANCELLED,

                    cancelledAt: new Date()
                }
            },
            {
                new: true,

                runValidators: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async findUserUsages(
        userId,
        options = {}
    ) {
        const repository =
            new BaseRepository(VoucherUsage);

        return repository.paginate(
            {
                userId
            },
            {
                ...options,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    async findVouchers(
        query = {},
        options = {}
    ) {
        const filter = {};

        if (
            typeof query.isActive === 'boolean'
        ) {
            filter.isActive = query.isActive;
        }

        if (query.discountType) {
            filter.discountType =
                query.discountType;
        }

        return this.paginate(
            filter,
            {
                ...options,

                page: query.page ?? 1,

                limit: query.limit ?? 20,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    async updateVoucher(
        voucherId,
        data,
        options = {}
    ) {
        return this.updateById(
            voucherId,
            {
                $set: data
            },
            options
        );
    }

    async deactivateVoucher(
        voucherId,
        options = {}
    ) {
        return this.updateById(
            voucherId,
            {
                $set: {
                    isActive: false
                }
            },
            options
        );
    }
}

module.exports = new VoucherRepository();