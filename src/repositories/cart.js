'use strict';

const BaseRepository = require('./base');

const {
    Cart
} = require('../models');

const MAX_CART_ITEMS = 100;
const MAX_ITEM_QUANTITY = 999;

class CartRepository extends BaseRepository {
    constructor() {
        super(Cart);
    }

    assertQuantity(quantity) {
        if (
            !Number.isSafeInteger(quantity) ||
            quantity < 1 ||
            quantity > MAX_ITEM_QUANTITY
        ) {
            throw new RangeError(
                'Invalid cart item quantity'
            );
        }
    }

    async findByUserId(
        userId,
        options = {}
    ) {
        return this.findOne(
            {
                userId
            },
            options
        );
    }

    async getOrCreateCart(
        userId,
        options = {}
    ) {
        return Cart.findOneAndUpdate(
            {
                userId
            },
            {
                $setOnInsert: {
                    userId,

                    items: [],

                    voucherId: null
                }
            },
            {
                new: true,

                upsert: true,

                runValidators: true,

                setDefaultsOnInsert: true,

                session: options.session
            }
        )
            .lean()
            .exec();
    }

    async findCartItem(
        userId,
        variantId,
        options = {}
    ) {
        const cart = await Cart.findOne(
            {
                userId,

                'items.variantId': variantId
            },
            {
                items: {
                    $elemMatch: {
                        variantId
                    }
                }
            }
        )
            .session(options.session || null)
            .lean()
            .exec();

        return cart?.items?.[0] || null;
    }

    async incrementItemQuantity(
        userId,
        variantId,
        quantity,
        options = {}
    ) {
        this.assertQuantity(quantity);

        return Cart.findOneAndUpdate(
            {
                userId,

                items: {
                    $elemMatch: {
                        variantId,

                        quantity: {
                            $lte:
                                MAX_ITEM_QUANTITY -
                                quantity
                        }
                    }
                }
            },
            {
                $inc: {
                    'items.$.quantity': quantity,

                    __v: 1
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

    async addNewItem(
        userId,
        item,
        options = {}
    ) {
        this.assertQuantity(item.quantity);

        return Cart.findOneAndUpdate(
            {
                userId,

                'items.variantId': {
                    $ne: item.variantId
                },

                [`items.${MAX_CART_ITEMS - 1}`]: {
                    $exists: false
                }
            },
            {
                $push: {
                    items: {
                        productId: item.productId,

                        variantId: item.variantId,

                        quantity: item.quantity,

                        isSelected: true,

                        addedAt: new Date()
                    }
                },

                $inc: {
                    __v: 1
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

    async updateItem(
        userId,
        variantId,
        data,
        options = {}
    ) {
        const update = {};

        if (data.quantity !== undefined) {
            this.assertQuantity(data.quantity);

            update['items.$.quantity'] =
                data.quantity;
        }

        if (
            typeof data.isSelected === 'boolean'
        ) {
            update['items.$.isSelected'] =
                data.isSelected;
        }

        if (Object.keys(update).length === 0) {
            throw new Error(
                'No cart fields to update'
            );
        }

        return Cart.findOneAndUpdate(
            {
                userId,

                'items.variantId': variantId
            },
            {
                $set: update,

                $inc: {
                    __v: 1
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

    async removeItem(
        userId,
        variantId,
        options = {}
    ) {
        return Cart.findOneAndUpdate(
            {
                userId,

                'items.variantId': variantId
            },
            {
                $pull: {
                    items: {
                        variantId
                    }
                },

                $inc: {
                    __v: 1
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

    async selectAllItems(
        userId,
        isSelected,
        options = {}
    ) {
        if (typeof isSelected !== 'boolean') {
            throw new TypeError(
                'Invalid selection value'
            );
        }

        return Cart.findOneAndUpdate(
            {
                userId
            },
            {
                $set: {
                    'items.$[].isSelected':
                        isSelected
                },

                $inc: {
                    __v: 1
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

    async findSelectedItems(
        userId,
        options = {}
    ) {
        const cart = await this.findByUserId(
            userId,
            options
        );

        if (!cart) {
            return [];
        }

        return cart.items.filter(
            item => item.isSelected
        );
    }

    async removePurchasedItems(
        userId,
        variantIds,
        expectedVersion,
        options = {}
    ) {
        if (
            !Array.isArray(variantIds) ||
            variantIds.length === 0
        ) {
            throw new Error(
                'Variant IDs are required'
            );
        }

        if (
            !Number.isSafeInteger(expectedVersion) ||
            expectedVersion < 0
        ) {
            throw new Error(
                'Cart version is required'
            );
        }

        return Cart.findOneAndUpdate(
            {
                userId,

                __v: expectedVersion
            },
            {
                $pull: {
                    items: {
                        variantId: {
                            $in: variantIds
                        }
                    }
                },

                $set: {
                    voucherId: null
                },

                $inc: {
                    __v: 1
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

    async applyVoucher(
        userId,
        voucherId,
        options = {}
    ) {
        return Cart.findOneAndUpdate(
            {
                userId
            },
            {
                $set: {
                    voucherId
                },

                $inc: {
                    __v: 1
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

    async removeVoucher(
        userId,
        options = {}
    ) {
        return this.applyVoucher(
            userId,
            null,
            options
        );
    }

    async clearCart(
        userId,
        options = {}
    ) {
        return Cart.findOneAndUpdate(
            {
                userId
            },
            {
                $set: {
                    items: [],

                    voucherId: null
                },

                $inc: {
                    __v: 1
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
}

module.exports = new CartRepository();