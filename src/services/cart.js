'use strict';

const mongoose = require('mongoose');

const {
    Cart,
    Product,
    ProductVariant
} = require('../models');

const {
    PRODUCT_STATUS,
    ERROR_CODES
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ConflictError
} = require('../errors');

const {
    calculateSubtotal,
    sumAmounts
} = require('../utils/currency');

const MAX_CART_ITEMS = 100;
const MAX_ITEM_QUANTITY = 999;

class CartService {

    // ==========================
    // HELPERS
    // ==========================

    assertQuantity(quantity) {
        if (
            !Number.isSafeInteger(quantity) ||
            quantity < 1 ||
            quantity > MAX_ITEM_QUANTITY
        ) {
            throw new BadRequestError(
                'Số lượng sản phẩm không hợp lệ',
                ERROR_CODES.INVALID_QUANTITY
            );
        }
    }

    async mutateCart(userId, operation) {
        const maxAttempts = 3;

        for (
            let attempt = 1;
            attempt <= maxAttempts;
            attempt++
        ) {
            try {
                return await mongoose.connection.transaction(
                    async session => {
                        let cart = await Cart.findOne({
                            userId
                        })
                            .session(session)
                            .exec();

                        if (!cart) {
                            cart = new Cart({
                                userId,
                                items: []
                            });
                        }

                        await operation(cart, session);

                        await cart.save({ session });

                        return {
                            updated: true,

                            cartId: String(cart._id),

                            itemCount: cart.items.length
                        };
                    }
                );

            } catch (error) {
                const retryable =
                    error.name === 'VersionError' ||
                    error.code === 11000;

                if (!retryable) {
                    throw error;
                }

                if (attempt === maxAttempts) {
                    throw new ConflictError(
                        'Giỏ hàng vừa thay đổi. Vui lòng thử lại.'
                    );
                }
            }
        }
    }

    // ==========================
    // VALIDATE PRODUCT
    // ==========================

    async validateProduct(
        productId,
        variantId,
        session = null
    ) {
        const product = await Product.findOne({
            _id: productId,

            status: PRODUCT_STATUS.ACTIVE,

            deletedAt: null
        })
            .session(session)
            .lean()
            .exec();

        if (!product) {
            throw new NotFoundError(
                'Sản phẩm không tồn tại hoặc đã ngừng bán',
                ERROR_CODES.PRODUCT_NOT_FOUND
            );
        }

        const variant =
            await ProductVariant.findOne({
                _id: variantId,

                productId,

                isActive: true
            })
                .session(session)
                .lean()
                .exec();

        if (!variant) {
            throw new NotFoundError(
                'Biến thể sản phẩm không tồn tại',
                ERROR_CODES.PRODUCT_VARIANT_NOT_FOUND
            );
        }

        return { product, variant };
    }

    // ==========================
    // GET CART
    // ==========================

    async getCart(userId) {
        const cart = await Cart.findOne({
            userId
        })
            .lean()
            .exec();

        if (!cart || !cart.items.length) {
            return {
                id: cart ? String(cart._id) : null,

                items: [],

                itemCount: 0,

                totalQuantity: 0,

                selectedQuantity: 0,

                subtotal: 0,

                voucherId: null,

                currency: 'VND'
            };
        }

        const productIds = [
            ...new Set(
                cart.items.map(
                    item => String(item.productId)
                )
            )
        ];

        const variantIds = [
            ...new Set(
                cart.items.map(
                    item => String(item.variantId)
                )
            )
        ];

        // Batch query:
        // Khong query MongoDB rieng cho tung cart item.
        const [products, variants] =
            await Promise.all([
                Product.find({
                    _id: { $in: productIds }
                })
                    .select(
                        '_id name slug thumbnail status deletedAt'
                    )
                    .lean()
                    .exec(),

                ProductVariant.find({
                    _id: { $in: variantIds }
                })
                    .select(
                        '_id productId name sku price originalPrice image attributes isActive'
                    )
                    .lean()
                    .exec()
            ]);

        const productMap = new Map(
            products.map(product => [
                String(product._id),
                product
            ])
        );

        const variantMap = new Map(
            variants.map(variant => [
                String(variant._id),
                variant
            ])
        );

        const items = cart.items.map(item => {
            const product = productMap.get(
                String(item.productId)
            );

            const variant = variantMap.get(
                String(item.variantId)
            );

            const isAvailable = Boolean(
                product &&
                variant &&
                !product.deletedAt &&

                product.status ===
                    PRODUCT_STATUS.ACTIVE &&

                variant.isActive &&

                String(variant.productId) ===
                    String(product._id)
            );

            const unitPrice = isAvailable
                ? variant.price
                : 0;

            return {
                productId: String(item.productId),

                variantId: String(item.variantId),

                productName:
                    product?.name || 'Sản phẩm không tồn tại',

                variantName:
                    variant?.name || null,

                sku: variant?.sku || null,

                image:
                    variant?.image ||
                    product?.thumbnail ||
                    null,

                attributes:
                    variant?.attributes || {},

                quantity: item.quantity,

                isSelected: item.isSelected,

                isAvailable,

                unitPrice,

                originalPrice:
                    variant?.originalPrice ?? null,

                subtotal: calculateSubtotal(
                    unitPrice,
                    item.quantity
                )
            };
        });

        const selectedItems = items.filter(
            item =>
                item.isSelected &&
                item.isAvailable
        );

        return {
            id: String(cart._id),

            items,

            itemCount: items.length,

            totalQuantity: items.reduce(
                (total, item) =>
                    total + item.quantity,
                0
            ),

            selectedQuantity: selectedItems.reduce(
                (total, item) =>
                    total + item.quantity,
                0
            ),

            subtotal: sumAmounts(
                selectedItems.map(
                    item => item.subtotal
                )
            ),

            voucherId: cart.voucherId || null,

            currency: 'VND'
        };
    }

    // ==========================
    // ADD CART ITEM
    // ==========================

    async addItem(userId, data) {
        this.assertQuantity(data.quantity);

        await this.mutateCart(
            userId,

            async (cart, session) => {
                await this.validateProduct(
                    data.productId,
                    data.variantId,
                    session
                );

                const existing = cart.items.find(
                    item =>
                        String(item.variantId) ===
                        String(data.variantId)
                );

                if (existing) {
                    const nextQuantity =
                        existing.quantity +
                        data.quantity;

                    this.assertQuantity(nextQuantity);

                    existing.quantity = nextQuantity;

                    existing.isSelected = true;

                } else {
                    if (
                        cart.items.length >=
                        MAX_CART_ITEMS
                    ) {
                        throw new ConflictError(
                            'Giỏ hàng đã đạt giới hạn 100 sản phẩm khác nhau',
                            ERROR_CODES.CART_LIMIT_EXCEEDED
                        );
                    }

                    cart.items.push({
                        productId: data.productId,

                        variantId: data.variantId,

                        quantity: data.quantity,

                        isSelected: true,

                        addedAt: new Date()
                    });
                }

                cart.voucherId = null;
            }
        );

        return this.getCart(userId);
    }

    // ==========================
    // UPDATE CART ITEM
    // ==========================

    async updateItem(userId, variantId, data) {
        if (data.quantity !== undefined) {
            this.assertQuantity(data.quantity);
        }

        await this.mutateCart(
            userId,

            async (cart, session) => {
                const item = cart.items.find(
                    item =>
                        String(item.variantId) ===
                        String(variantId)
                );

                if (!item) {
                    throw new NotFoundError(
                        'Không tìm thấy sản phẩm trong giỏ hàng',
                        ERROR_CODES.CART_ITEM_NOT_FOUND
                    );
                }

                if (
                    data.quantity !== undefined ||
                    data.isSelected === true
                ) {
                    await this.validateProduct(
                        item.productId,
                        item.variantId,
                        session
                    );
                }

                if (data.quantity !== undefined) {
                    item.quantity = data.quantity;
                }

                if (data.isSelected !== undefined) {
                    item.isSelected =
                        data.isSelected;
                }

                cart.voucherId = null;
            }
        );

        return this.getCart(userId);
    }

    // ==========================
    // REMOVE CART ITEM
    // ==========================

    async removeItem(userId, variantId) {
        await this.mutateCart(
            userId,

            async cart => {
                const index = cart.items.findIndex(
                    item =>
                        String(item.variantId) ===
                        String(variantId)
                );

                if (index === -1) {
                    throw new NotFoundError(
                        'Không tìm thấy sản phẩm trong giỏ hàng',
                        ERROR_CODES.CART_ITEM_NOT_FOUND
                    );
                }

                cart.items.splice(index, 1);

                cart.voucherId = null;
            }
        );

        return this.getCart(userId);
    }

    // ==========================
    // SELECT ALL ITEMS
    // ==========================

    async selectAll(userId, isSelected) {
        if (typeof isSelected !== 'boolean') {
            throw new BadRequestError(
                'Trạng thái lựa chọn không hợp lệ'
            );
        }

        await this.mutateCart(
            userId,

            async cart => {
                for (const item of cart.items) {
                    item.isSelected = isSelected;
                }

                cart.voucherId = null;
            }
        );

        return this.getCart(userId);
    }

    // ==========================
    // APPLY VOUCHER
    // ==========================

    async applyVoucher(userId, code) {
        const voucherService =
            require('./voucher');

        const cart = await this.getCart(userId);

        const selectedItems = cart.items.filter(
            item =>
                item.isSelected &&
                item.isAvailable
        );

        if (!selectedItems.length) {
            throw new BadRequestError(
                'Chưa chọn sản phẩm để áp dụng mã giảm giá',
                ERROR_CODES.CART_EMPTY
            );
        }

        const result =
            await voucherService.preview(
                code,
                userId,
                selectedItems,
                0
            );

        await this.mutateCart(
            userId,

            async currentCart => {
                const signature = items =>
                    JSON.stringify(
                        items
                            .filter(item => item.isSelected)
                            .map(item => [
                                String(item.variantId),
                                item.quantity
                            ])
                            .sort((a, b) =>
                                a[0].localeCompare(b[0])
                            )
                    );

                if (
                    signature(currentCart.items) !==
                    signature(cart.items)
                ) {
                    throw new ConflictError(
                        'Giỏ hàng đã thay đổi. Vui lòng áp dụng lại mã giảm giá.'
                    );
                }

                currentCart.voucherId =
                    result.voucherId;
            }
        );

        return {
            ...await this.getCart(userId),

            voucher: result
        };
    }

    // ==========================
    // REMOVE VOUCHER
    // ==========================

    async removeVoucher(userId) {
        await this.mutateCart(
            userId,

            async cart => {
                cart.voucherId = null;
            }
        );

        return this.getCart(userId);
    }

    // ==========================
    // CLEAR CART
    // ==========================

    async clearCart(userId) {
        await this.mutateCart(
            userId,

            async cart => {
                cart.items = [];

                cart.voucherId = null;
            }
        );

        return {
            cleared: true
        };
    }

    // ==========================
    // REMOVE PURCHASED ITEMS
    // ==========================

    async removePurchasedItems(
        userId,
        purchasedItems,
        options = {}
    ) {
        const session = options.session;

        if (!session || !session.inTransaction()) {
            throw new Error(
                'Active transaction is required'
            );
        }

        const cart = await Cart.findOne({
            userId
        })
            .session(session)
            .exec();

        if (!cart) {
            return;
        }

        const purchasedMap = new Map();

        for (const item of purchasedItems) {
            this.assertQuantity(item.quantity);

            const key = String(item.variantId);

            purchasedMap.set(
                key,
                (purchasedMap.get(key) || 0) +
                item.quantity
            );
        }

        for (
            let index = cart.items.length - 1;
            index >= 0;
            index--
        ) {
            const item = cart.items[index];

            const purchasedQuantity =
                purchasedMap.get(
                    String(item.variantId)
                );

            if (!purchasedQuantity) {
                continue;
            }

            if (item.quantity <= purchasedQuantity) {
                cart.items.splice(index, 1);
            } else {
                item.quantity -= purchasedQuantity;
            }
        }

        cart.voucherId = null;

        await cart.save({ session });
    }
}

module.exports = new CartService();