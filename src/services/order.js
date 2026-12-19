
'use strict';

const mongoose = require('mongoose');

const {
    User,
    Cart,
    Product,
    ProductVariant,
    Inventory,
    InventoryTransaction,
    Order,
    Address,
    Store,
    Voucher,
    VoucherUsage,
    AuditLog
} = require('../models');

const {
    publishOrderCreated,
    publishOrderUpdated,
    safePublish
} = require('../sockets/publisher');
const {
    createLogger
} = require('../utils/logger');

const logger = createLogger('order-service');

const {
    ROLES,
    ERROR_CODES,
    ORDER_STATUS,
    ORDER_PAYMENT_STATUS,
    DELIVERY_STATUS,
    canTransitionOrder
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ForbiddenError,
    ConflictError
} = require('../errors');

const {
    generateOrderCode
} = require('../utils/orderCode');

const {
    calculateSubtotal,
    calculatePercentageDiscount,
    calculateFixedDiscount,
    calculateOrderTotal,
    sumAmounts
} = require('../utils/currency');

const {
    fromGeoJSONPoint,
    haversineDistance
} = require('../utils/geo');



const deliveryService = require('./delivery');

const paymentService = require('./payment');

const settingService = require('./setting');

const {
    scheduleOrderExpiration,
    DEFAULT_TIMEOUT_MINUTES
} = require('../queues/order');

async function publishOrderRealtime(
    orderId,
    isNew = false
) {
    await safePublish(logger, async () => {

        const order = await Order.findById(orderId)
            .select(
                '_id userId orderCode status ' +
                'paymentStatus totalAmount updatedAt'
            )
            .lean()
            .exec();

        if (!order) {
            return;
        }

        if (isNew) {

            publishOrderCreated(order);

        } else {

            publishOrderUpdated(order);
        }
    });
}

async function enqueueOrderExpiration(order) {

    if (
        !order ||
        order.status !== ORDER_STATUS.PENDING ||
        order.paymentStatus !==
        ORDER_PAYMENT_STATUS.UNPAID ||
        !order.expiresAt
    ) {
        return false;
    }

    try {

        await scheduleOrderExpiration(
            order._id,
            new Date(order.expiresAt)
        );

        return true;

    } catch (error) {

        logger.error(
            {
                err: error,

                orderId: String(order._id)
            },
            'Failed to schedule order expiration'
        );

        return false;
    }
}

class OrderService {

    // ==========================
    // HELPERS
    // ==========================

    assertCustomer(actor) {
        if (!actor || actor.role !== ROLES.CUSTOMER) {
            throw new ForbiddenError(
                'Chỉ khách hàng được đặt hàng'
            );
        }
    }

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền quản lý đơn hàng'
            );
        }
    }

    assertIdempotencyKey(key) {
        if (
            typeof key !== 'string' ||
            !/^[a-zA-Z0-9_-]{16,128}$/.test(key)
        ) {
            throw new BadRequestError(
                'Idempotency-Key không hợp lệ'
            );
        }
    }

    serialize(order) {
        const data = typeof order.toObject === 'function'
            ? order.toObject()
            : { ...order };

        delete data.__v;
        delete data.idempotencyKey;

        return data;
    }

    // ==========================
    // LOAD SELECTED CART ITEMS
    // ==========================

    async loadCart(userId, session = null) {
        const cart = await Cart.findOne({
            userId
        })
            .session(session)
            .lean()
            .exec();

        const selectedItems = cart?.items?.filter(
            item => item.isSelected
        ) || [];

        if (!selectedItems.length) {
            throw new BadRequestError(
                'Giỏ hàng chưa có sản phẩm được chọn',
                ERROR_CODES.CART_EMPTY
            );
        }

        if (selectedItems.length > 100) {
            throw new BadRequestError(
                'Đơn hàng có quá nhiều sản phẩm'
            );
        }

        return {
            cart,
            selectedItems
        };
    }

    // ==========================
    // BUILD ORDER ITEMS
    // ==========================

    async buildOrderItems(
        selectedItems,
        session = null
    ) {
        const variantIds = selectedItems.map(
            item => item.variantId
        );

        const variants = await ProductVariant.find({
            _id: { $in: variantIds },

            isActive: true
        })
            .session(session)
            .lean()
            .exec();

        const productIds = [
            ...new Set(
                variants.map(
                    variant => String(variant.productId)
                )
            )
        ];

        const products = await Product.find({
            _id: { $in: productIds },

            status: 'ACTIVE',

            deletedAt: null
        })
            .session(session)
            .lean()
            .exec();

        const variantMap = new Map(
            variants.map(
                variant => [
                    String(variant._id),
                    variant
                ]
            )
        );

        const productMap = new Map(
            products.map(
                product => [
                    String(product._id),
                    product
                ]
            )
        );

        const seen = new Set();

        return selectedItems.map(item => {
            const variantId = String(item.variantId);

            if (seen.has(variantId)) {
                throw new ConflictError(
                    'Giỏ hàng chứa sản phẩm trùng lặp'
                );
            }

            seen.add(variantId);

            const variant = variantMap.get(variantId);

            if (!variant) {
                throw new NotFoundError(
                    'Phiên bản sản phẩm không còn tồn tại',
                    ERROR_CODES.PRODUCT_VARIANT_NOT_FOUND
                );
            }

            const product = productMap.get(
                String(variant.productId)
            );

            if (
                !product ||
                String(product._id) !==
                String(item.productId)
            ) {
                throw new ConflictError(
                    'Sản phẩm không còn được bán',
                    ERROR_CODES.PRODUCT_INACTIVE
                );
            }

            if (
                !Number.isSafeInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 999
            ) {
                throw new BadRequestError(
                    'Số lượng sản phẩm không hợp lệ'
                );
            }

            const unitPrice = variant.price;

            return {
                productId: product._id,

                variantId: variant._id,

                categoryId: product.categoryId,

                productName: product.name,

                variantName: variant.name,

                sku: variant.sku,

                image: variant.image ||
                    product.thumbnail,

                unitPrice,

                quantity: item.quantity,

                subtotal: calculateSubtotal(
                    unitPrice,
                    item.quantity
                )
            };
        });
    }

    // ==========================
    // CALCULATE VOUCHER
    // ==========================

    async calculateVoucher(
        userId,
        code,
        items,
        subtotal,
        shippingFee,
        session = null
    ) {
        if (!code) {
            return {
                voucher: null,
                discountAmount: 0
            };
        }

        const voucher = await Voucher.findOne({
            code: String(code).trim().toUpperCase()
        })
            .session(session)
            .lean()
            .exec();

        if (!voucher) {
            throw new NotFoundError(
                'Không tìm thấy mã giảm giá',
                ERROR_CODES.VOUCHER_NOT_FOUND
            );
        }

        const now = new Date();

        if (
            !voucher.isActive ||
            voucher.startAt > now ||
            voucher.endAt <= now
        ) {
            throw new BadRequestError(
                'Mã giảm giá không còn hiệu lực'
            );
        }

        if (
            voucher.usageLimit != null &&
            voucher.usedCount >= voucher.usageLimit
        ) {
            throw new ConflictError(
                'Mã giảm giá đã hết lượt sử dụng'
            );
        }

        if (subtotal < voucher.minOrderAmount) {
            throw new BadRequestError(
                'Đơn hàng chưa đạt giá trị tối thiểu',
                ERROR_CODES.VOUCHER_MIN_ORDER
            );
        }

        const userUsage = await VoucherUsage.countDocuments({
            voucherId: voucher._id,

            userId,

            status: {
                $in: ['RESERVED', 'USED']
            }
        })
            .session(session)
            .exec();

        if (
            voucher.usageLimitPerUser != null &&
            userUsage >= voucher.usageLimitPerUser
        ) {
            throw new ConflictError(
                'Bạn đã hết lượt sử dụng mã giảm giá',
                ERROR_CODES.VOUCHER_USER_LIMIT
            );
        }

        const allowedProducts = new Set(
            (voucher.applicableProducts || [])
                .map(String)
        );

        const allowedCategories = new Set(
            (voucher.applicableCategories || [])
                .map(String)
        );

        const restricted =
            allowedProducts.size > 0 ||
            allowedCategories.size > 0;

        const eligibleItems = items.filter(item => {
            return !restricted ||
                allowedProducts.has(
                    String(item.productId)
                ) ||
                allowedCategories.has(
                    String(item.categoryId)
                );
        });

        if (!eligibleItems.length) {
            throw new BadRequestError(
                'Mã giảm giá không áp dụng cho sản phẩm này',
                ERROR_CODES.VOUCHER_NOT_APPLICABLE
            );
        }

        const eligibleSubtotal = sumAmounts(
            eligibleItems.map(item => item.subtotal)
        );

        let discountAmount = 0;

        switch (voucher.discountType) {
            case 'PERCENTAGE':
                discountAmount =
                    calculatePercentageDiscount(
                        eligibleSubtotal,
                        voucher.discountValue,
                        voucher.maxDiscountAmount ?? null
                    );

                break;

            case 'FIXED_AMOUNT':
                discountAmount =
                    calculateFixedDiscount(
                        eligibleSubtotal,
                        voucher.discountValue
                    );

                break;

            case 'FREE_SHIPPING':
                discountAmount = Math.min(
                    shippingFee,

                    voucher.maxDiscountAmount ??
                    shippingFee
                );

                break;

            default:
                throw new BadRequestError(
                    'Loại voucher không hợp lệ'
                );
        }

        return {
            voucher,
            discountAmount
        };
    }

    // ==========================
    // BUILD TOTALS
    // ==========================

    buildTotals(
        items,
        shippingFee,
        discountAmount
    ) {
        const subtotal = sumAmounts(
            items.map(item => item.subtotal)
        );

        if (
            !Number.isSafeInteger(shippingFee) ||
            shippingFee < 0 ||
            !Number.isSafeInteger(discountAmount) ||
            discountAmount < 0
        ) {
            throw new BadRequestError(
                'Thông tin giá tiền không hợp lệ'
            );
        }

        // Includes free-shipping vouchers.
        const gross = sumAmounts([
            subtotal,
            shippingFee
        ]);

        if (discountAmount > gross) {
            throw new BadRequestError(
                'Số tiền giảm giá không hợp lệ'
            );
        }

        return {
            subtotal,

            discountAmount,

            shippingFee,

            totalAmount: gross - discountAmount,

            currency: 'VND'
        };
    }

    // ==========================
    // CHECKOUT PREVIEW
    // ==========================

    async previewCheckout(data, actor) {
        this.assertCustomer(actor);

        const { selectedItems } =
            await this.loadCart(actor.id);

        const items = await this.buildOrderItems(
            selectedItems
        );

        const shipping =
            await deliveryService.estimateShipping(
                actor.id,
                data,
                items
            );

        const subtotal = sumAmounts(
            items.map(item => item.subtotal)
        );

        const { voucher, discountAmount } =
            await this.calculateVoucher(
                actor.id,

                data.voucherCode,

                items,

                subtotal,

                shipping.shippingFee
            );

        return {
            items,

            shipping,

            voucher: voucher
                ? {
                    code: voucher.code,

                    name: voucher.name,

                    discountAmount
                }
                : null,

            ...this.buildTotals(
                items,
                shipping.shippingFee,
                discountAmount
            )
        };
    }

    // ==========================
    // CHANGE INVENTORY
    // ==========================

    async changeInventory({
        order,
        item,
        type,
        actorId,
        session
    }) {
        if (!session?.inTransaction()) {
            throw new Error(
                'Active transaction is required'
            );
        }

        const quantity = item.quantity;

        if (
            !Number.isSafeInteger(quantity) ||
            quantity <= 0
        ) {
            throw new BadRequestError(
                'Số lượng tồn kho không hợp lệ'
            );
        }

        const filter = {
            variantId: item.variantId,

            storeId: order.storeId
        };

        let increment;

        switch (type) {
            case 'RESERVE':
                filter.$expr = {
                    $gte: [
                        {
                            $subtract: [
                                '$quantity',
                                '$reservedQuantity'
                            ]
                        },
                        quantity
                    ]
                };

                increment = {
                    reservedQuantity: quantity
                };

                break;

            case 'RELEASE':
                filter.reservedQuantity = {
                    $gte: quantity
                };

                increment = {
                    reservedQuantity: -quantity
                };

                break;

            case 'SALE':
                filter.quantity = {
                    $gte: quantity
                };

                filter.reservedQuantity = {
                    $gte: quantity
                };

                increment = {
                    quantity: -quantity,

                    reservedQuantity: -quantity
                };

                break;

            case 'RETURN':
                increment = {
                    quantity
                };

                break;

            default:
                throw new BadRequestError(
                    'Loại giao dịch tồn kho không hợp lệ'
                );
        }

        const operationId = [
            String(order._id),
            String(item.variantId),
            type
        ].join(':');

        const existing =
            await InventoryTransaction.exists({
                operationId
            }).session(session);

        if (existing) {
            throw new ConflictError(
                'Giao dịch tồn kho đã được thực hiện'
            );
        }

        const before = await Inventory.findOneAndUpdate(
            filter,
            {
                $inc: increment
            },
            {
                new: false,
                session
            }
        )
            .lean()
            .exec();

        if (!before) {
            throw new ConflictError(
                `Tồn kho không hợp lệ: ${item.productName}`,
                ERROR_CODES.INSUFFICIENT_STOCK
            );
        }

        await InventoryTransaction.create([
            {
                inventoryId: before._id,

                variantId: item.variantId,

                storeId: order.storeId,

                type,

                quantity,

                beforeQuantity: before.quantity,

                afterQuantity:
                    before.quantity +
                    (increment.quantity || 0),

                beforeReservedQuantity:
                    before.reservedQuantity,

                afterReservedQuantity:
                    before.reservedQuantity +
                    (increment.reservedQuantity || 0),

                orderId: order._id,

                performedBy: actorId,

                operationId,

                note: `Order ${order.orderCode}`
            }
        ], { session });
    }

    // ==========================
    // RESERVE VOUCHER
    // ==========================

    async reserveVoucher(
        voucher,
        order,
        session
    ) {
        if (!voucher) {
            return;
        }

        const now = new Date();

        const updated = await Voucher.findOneAndUpdate(
            {
                _id: voucher._id,

                isActive: true,

                startAt: { $lte: now },

                endAt: { $gt: now },

                $or: [
                    { usageLimit: null },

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
                session
            }
        );

        if (!updated) {
            throw new ConflictError(
                'Mã giảm giá đã hết lượt sử dụng'
            );
        }

        await VoucherUsage.create([
            {
                voucherId: voucher._id,

                userId: order.userId,

                orderId: order._id,

                discountAmount:
                    order.discountAmount,

                status: 'RESERVED'
            }
        ], { session });
    }

    // ==========================
    // RELEASE VOUCHER
    // ==========================

    async releaseVoucher(order, session) {
        if (!order.voucherId) {
            return;
        }

        const usage =
            await VoucherUsage.findOneAndUpdate(
                {
                    voucherId: order.voucherId,

                    orderId: order._id,

                    status: 'RESERVED'
                },
                {
                    $set: {
                        status: 'CANCELLED',

                        cancelledAt: new Date()
                    }
                },
                {
                    new: true,
                    session
                }
            );

        if (!usage) {
            throw new ConflictError(
                'Không tìm thấy lượt voucher đang giữ'
            );
        }

        const result = await Voucher.updateOne(
            {
                _id: order.voucherId,

                usedCount: { $gt: 0 }
            },
            {
                $inc: {
                    usedCount: -1
                }
            },
            { session }
        );

        if (!result.modifiedCount) {
            throw new ConflictError(
                'Dữ liệu voucher không nhất quán'
            );
        }
    }

    // ==========================
    // CREATE ORDER
    // ==========================

    async createOrder(
        data,
        actor,
        idempotencyKey
    ) {
        this.assertCustomer(actor);

        this.assertIdempotencyKey(idempotencyKey);

        paymentService.validatePaymentMethod(
            data.paymentMethod
        );

        const userId = actor.id;

        const existing = await Order.findOne({
            userId,
            idempotencyKey
        })
            .lean()
            .exec();

        if (existing) {
            return this.serialize(existing);
        }

        // External API calls stay outside transaction.
        const preview = await this.previewCheckout(
            data,
            actor
        );

        const orderCode = generateOrderCode();

        const configuredTimeout =
            await settingService.getValue(
                'order.pendingTimeoutMinutes'
            );

        const timeoutMinutes =
            Number.isSafeInteger(configuredTimeout) &&
                configuredTimeout >= 1 &&
                configuredTimeout <= 10080

                ? configuredTimeout

                : DEFAULT_TIMEOUT_MINUTES;

        const expiresAt = new Date(
            Date.now() + timeoutMinutes * 60 * 1000
        );

        let result;

        try {
            result = await mongoose.connection.transaction(
                async session => {
                    const duplicate =
                        await Order.findOne({
                            userId,
                            idempotencyKey
                        })
                            .session(session)
                            .lean()
                            .exec();

                    if (duplicate) {
                        return {
                            order: this.serialize(duplicate),
                            orderId: String(duplicate._id),
                            isNew: false
                        };
                    }

                    // Serialize checkout per customer.
                    const owner = await User.updateOne(
                        {
                            _id: userId,

                            role: ROLES.CUSTOMER,

                            status: 'ACTIVE',

                            deletedAt: null
                        },
                        {
                            $inc: { __v: 1 }
                        },
                        { session }
                    );

                    if (!owner.matchedCount) {
                        throw new ForbiddenError(
                            'Tài khoản không thể đặt hàng'
                        );
                    }

                    const { cart, selectedItems } =
                        await this.loadCart(
                            userId,
                            session
                        );

                    const items =
                        await this.buildOrderItems(
                            selectedItems,
                            session
                        );

                    const fingerprint = list =>
                        JSON.stringify(
                            list.map(item => ({
                                variantId:
                                    String(item.variantId),

                                quantity: item.quantity,

                                unitPrice: item.unitPrice
                            }))
                                .sort((a, b) =>
                                    a.variantId.localeCompare(
                                        b.variantId
                                    )
                                )
                        );

                    if (
                        fingerprint(items) !==
                        fingerprint(preview.items)
                    ) {
                        throw new ConflictError(
                            'Giỏ hàng hoặc giá sản phẩm đã thay đổi'
                        );
                    }

                    const address =
                        await Address.findOne({
                            _id: data.addressId,
                            userId
                        })
                            .session(session)
                            .lean()
                            .exec();

                    if (!address) {
                        throw new NotFoundError(
                            'Không tìm thấy địa chỉ',
                            ERROR_CODES.ADDRESS_NOT_FOUND
                        );
                    }

                    const store = await Store.findOne({
                        _id: preview.shipping.storeId,

                        isActive: true
                    })
                        .session(session)
                        .lean()
                        .exec();

                    if (!store) {
                        throw new ConflictError(
                            'Cửa hàng không còn hoạt động'
                        );
                    }

                    const destination =
                        fromGeoJSONPoint(
                            address.location
                        );

                    const origin =
                        fromGeoJSONPoint(
                            store.location
                        );

                    const sameCoordinates = (a, b) =>
                        a.latitude === b.latitude &&
                        a.longitude === b.longitude;

                    if (
                        !sameCoordinates(
                            destination,
                            preview.shipping.destination
                        ) ||
                        !sameCoordinates(
                            origin,
                            preview.shipping.origin
                        )
                    ) {
                        throw new ConflictError(
                            'Địa chỉ giao hàng đã thay đổi'
                        );
                    }

                    const distance = haversineDistance(
                        origin.latitude,

                        origin.longitude,

                        destination.latitude,

                        destination.longitude
                    );

                    if (distance > store.deliveryRadiusKm) {
                        throw new BadRequestError(
                            'Địa chỉ nằm ngoài vùng giao hàng'
                        );
                    }

                    const subtotal = sumAmounts(
                        items.map(item => item.subtotal)
                    );

                    const {
                        voucher,
                        discountAmount
                    } = await this.calculateVoucher(
                        userId,

                        data.voucherCode,

                        items,

                        subtotal,

                        preview.shipping.shippingFee,

                        session
                    );

                    const totals = this.buildTotals(
                        items,

                        preview.shipping.shippingFee,

                        discountAmount
                    );

                    if (
                        totals.totalAmount !==
                        preview.totalAmount
                    ) {
                        throw new ConflictError(
                            'Giá trị đơn hàng đã thay đổi'
                        );
                    }

                    const order = new Order({
                        orderCode,

                        userId,

                        storeId: store._id,

                        items: items.map(item => {
                            const {
                                categoryId,
                                ...orderItem
                            } = item;

                            return orderItem;
                        }),

                        shippingAddress: {
                            recipientName:
                                address.recipientName,

                            phone: address.phone,

                            province: address.province,

                            district: address.district,

                            ward: address.ward,

                            addressDetail:
                                address.addressDetail,

                            latitude:
                                destination.latitude,

                            longitude:
                                destination.longitude
                        },

                        ...totals,

                        voucherId:
                            voucher?._id || null,

                        voucherCode:
                            voucher?.code || null,

                        paymentMethod:
                            data.paymentMethod,

                        paymentStatus:
                            totals.totalAmount === 0
                                ? ORDER_PAYMENT_STATUS.PAID
                                : ORDER_PAYMENT_STATUS.UNPAID,

                        status: ORDER_STATUS.PENDING,

                        expiresAt:
                            totals.totalAmount === 0
                                ? null
                                : expiresAt,
                        customerNote:
                            data.customerNote,

                        idempotencyKey
                    });

                    // Sequential operations in transaction.
                    for (const item of items) {
                        await this.changeInventory({
                            order,

                            item,

                            type: 'RESERVE',

                            actorId: userId,

                            session
                        });
                    }

                    await this.reserveVoucher(
                        voucher,
                        order,
                        session
                    );

                    await order.save({ session });

                    await paymentService.createPayment(
                        order,
                        { session }
                    );

                    await deliveryService.createDelivery(
                        order,

                        preview.shipping,

                        { session }
                    );

                    const cartUpdate =
                        await Cart.updateOne(
                            {
                                _id: cart._id,

                                __v: cart.__v
                            },
                            {
                                $pull: {
                                    items: {
                                        variantId: {
                                            $in: items.map(
                                                item =>
                                                    item.variantId
                                            )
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
                            { session }
                        );

                    if (!cartUpdate.modifiedCount) {
                        throw new ConflictError(
                            'Giỏ hàng vừa được cập nhật'
                        );
                    }

                    return {
                        order: this.serialize(order),
                        orderId: String(order._id),
                        isNew: true
                    };
                }
            );

        } catch (error) {
            if (error.code === 11000) {
                const duplicate = await Order.findOne({
                    userId,
                    idempotencyKey
                })
                    .lean()
                    .exec();

                if (duplicate) {
                    return this.serialize(duplicate);
                }
            }

            throw error;
        }
        if (result.isNew) {

            await Promise.all([

                publishOrderRealtime(
                    result.orderId,
                    true
                ),

                enqueueOrderExpiration(
                    result.order
                )
            ]);
        }

        return result.order;
    }

    // ==========================
    // GET ORDER BY ID
    // ==========================

    async getOrderById(orderId, actor) {
        if (!actor) {
            throw new ForbiddenError();
        }

        const filter = {
            _id: orderId
        };

        if (actor.role === ROLES.CUSTOMER) {
            filter.userId = actor.id;

        } else if (![
            ROLES.MANAGER,
            ROLES.SUPPORT
        ].includes(actor.role)) {
            throw new ForbiddenError();
        }

        const order = await Order.findOne(filter)
            .lean()
            .exec();

        if (!order) {
            throw new NotFoundError(
                'Không tìm thấy đơn hàng',
                ERROR_CODES.ORDER_NOT_FOUND
            );
        }

        return this.serialize(order);
    }

    // ==========================
    // GET ORDERS
    // ==========================

    async getOrders(query = {}, actor) {
        if (!actor) {
            throw new ForbiddenError();
        }

        const filter = {};

        if (actor.role === ROLES.CUSTOMER) {
            filter.userId = actor.id;

        } else if (![
            ROLES.MANAGER,
            ROLES.SUPPORT
        ].includes(actor.role)) {
            throw new ForbiddenError();
        }

        const page = query.page ?? 1;
        const limit = query.limit ?? 20;

        const skip = (page - 1) * limit;

        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100 ||
            skip > 10000
        ) {
            throw new BadRequestError(
                'Phân trang không hợp lệ'
            );
        }

        if (query.status) {
            filter.status = query.status;
        }

        if (query.paymentStatus) {
            filter.paymentStatus =
                query.paymentStatus;
        }

        if (query.search) {
            filter.orderCode = String(
                query.search
            ).trim().toUpperCase();
        }

        if (query.fromDate || query.toDate) {
            filter.createdAt = {};

            if (query.fromDate) {
                filter.createdAt.$gte =
                    query.fromDate;
            }

            if (query.toDate) {
                filter.createdAt.$lte =
                    query.toDate;
            }
        }

        const sortBy = [
            'createdAt',
            'totalAmount'
        ].includes(query.sortBy)
            ? query.sortBy
            : 'createdAt';

        const direction =
            query.sortOrder === 'asc' ? 1 : -1;

        const [orders, total] = await Promise.all([
            Order.find(filter)
                .sort({
                    [sortBy]: direction,
                    _id: direction
                })
                .skip(skip)
                .limit(limit)
                .lean()
                .exec(),

            Order.countDocuments(filter)
        ]);

        return {
            items: orders.map(
                order => this.serialize(order)
            ),

            pagination: {
                page,

                limit,

                total,

                totalPages:
                    Math.ceil(total / limit),

                hasNextPage:
                    page * limit < total,

                hasPreviousPage:
                    page > 1
            }
        };
    }


    // ==========================================
    // EXPIRE PENDING ORDER
    // INTERNAL SYSTEM USE ONLY
    // ==========================================

    async expirePendingOrder(
        orderId,
        expiresAt
    ) {
        if (
            !Number.isSafeInteger(expiresAt) ||
            expiresAt <= 0
        ) {
            throw new BadRequestError(
                'Thời gian hết hạn không hợp lệ'
            );
        }

        if (Date.now() < expiresAt) {
            return {
                expired: false,

                reason: 'NOT_EXPIRED'
            };
        }

        const result =
            await mongoose.connection.transaction(
                async session => {

                    const order = await Order.findOne({
                        _id: orderId,

                        status: ORDER_STATUS.PENDING,

                        paymentStatus:
                            ORDER_PAYMENT_STATUS.UNPAID,

                        expiresAt: {
                            $eq: new Date(expiresAt),

                            $lte: new Date()
                        }
                    })
                        .session(session)
                        .exec();

                    if (!order) {
                        return {
                            expired: false,

                            reason:
                                'ORDER_NOT_ELIGIBLE'
                        };
                    }

                    // Release reserved inventory.
                    for (const item of order.items) {

                        await this.changeInventory({
                            order,

                            item,

                            type: 'RELEASE',

                            actorId: null,

                            session
                        });
                    }

                    // Release reserved voucher.
                    await this.releaseVoucher(
                        order,
                        session
                    );

                    // Cancel pending payment.
                    await paymentService.cancelPendingPayment(
                        order._id,
                        { session }
                    );

                    // Cancel delivery.
                    await deliveryService.transitionStatus(
                        order._id,

                        DELIVERY_STATUS.CANCELLED,

                        {},

                        { session }
                    );

                    order.status =
                        ORDER_STATUS.CANCELLED;

                    order.cancellationReason =
                        'Đơn hàng quá thời gian chờ xác nhận';

                    order.cancelledAt =
                        new Date();

                    await order.save({
                        session
                    });

                    await AuditLog.create([
                        {
                            role: 'SYSTEM',

                            action: 'ORDER_EXPIRED',

                            resource: 'Order',

                            resourceId: order._id,

                            description:
                                'Hệ thống tự động hủy đơn quá hạn',

                            oldData: {
                                status:
                                    ORDER_STATUS.PENDING
                            },

                            newData: {
                                status:
                                    ORDER_STATUS.CANCELLED
                            },

                            status: 'SUCCESS'
                        }
                    ], { session });

                    return {
                        expired: true,

                        order:
                            this.serialize(order)
                    };
                }
            );

        // Publish only after transaction commit.
        if (result.expired) {

            await publishOrderRealtime(
                orderId
            );
        }

        return result;
    }

    // ==========================
    // CANCEL ORDER
    // ==========================

    async cancelOrder(orderId, reason, actor) {
        if (!actor || ![
            ROLES.CUSTOMER,
            ROLES.MANAGER
        ].includes(actor.role)) {
            throw new ForbiddenError();
        }
        const result = await mongoose.connection.transaction(
            async session => {
                const filter = {
                    _id: orderId
                };

                if (actor.role === ROLES.CUSTOMER) {
                    filter.userId = actor.id;
                }

                const order =
                    await Order.findOne(filter)
                        .session(session)
                        .exec();

                if (!order) {
                    throw new NotFoundError(
                        'Không tìm thấy đơn hàng'
                    );
                }

                if (
                    order.status ===
                    ORDER_STATUS.CANCELLED
                ) {
                    return {
                        order: this.serialize(order),
                        isUpdated: false
                    };
                }

                const allowed =
                    actor.role === ROLES.CUSTOMER
                        ? [ORDER_STATUS.PENDING]
                        : [
                            ORDER_STATUS.PENDING,
                            ORDER_STATUS.CONFIRMED,
                            ORDER_STATUS.PROCESSING,
                            ORDER_STATUS.PACKED
                        ];

                if (!allowed.includes(order.status)) {
                    throw new ConflictError(
                        'Đơn hàng không thể hủy',
                        ERROR_CODES.ORDER_CANNOT_CANCEL
                    );
                }

                for (const item of order.items) {
                    await this.changeInventory({
                        order,

                        item,

                        type: 'RELEASE',

                        actorId: actor.id,

                        session
                    });
                }

                await this.releaseVoucher(
                    order,
                    session
                );

                await paymentService.cancelPendingPayment(
                    order._id,
                    { session }
                );

                await deliveryService.transitionStatus(
                    order._id,

                    DELIVERY_STATUS.CANCELLED,

                    {},

                    { session }
                );


                order.status = ORDER_STATUS.CANCELLED;

                order.cancellationReason =
                    reason || 'Hủy đơn hàng';

                order.cancelledAt = new Date();

                await order.save({ session });

                return {
                    order: this.serialize(order),
                    isUpdated: true
                };
            }
        );

        // REALTIME AFTER TRANSACTION COMMIT

        if (result.isUpdated) {
            await publishOrderRealtime(orderId);
        }

        return result.order;
    }


    // ==========================
    // UPDATE ORDER STATUS
    // ==========================

    // ==========================================
    // UPDATE ORDER STATUS
    // ==========================================

    async updateOrderStatus(
        orderId,
        data,
        actor
    ) {

        this.assertManager(actor);

        const nextStatus = data.status;

        if (
            nextStatus === ORDER_STATUS.CANCELLED
        ) {

            return this.cancelOrder(
                orderId,
                data.reason,
                actor
            );
        }

        if (
            nextStatus === ORDER_STATUS.RETURNED
        ) {

            throw new BadRequestError(
                'Sử dụng chức năng xác nhận hàng hoàn'
            );
        }

        // SHIPPING và DELIVERED chỉ được
        // thực hiện thông qua nghiệp vụ Shipper.

        if ([

            ORDER_STATUS.SHIPPING,

            ORDER_STATUS.DELIVERED

        ].includes(nextStatus)) {

            throw new ConflictError(
                'Shipper phải xác nhận lấy hàng hoặc giao hàng thành công'
            );
        }

        const result =
            await mongoose.connection.transaction(

                async session => {

                    const order =
                        await Order.findById(orderId)

                            .session(session)

                            .exec();

                    if (!order) {

                        throw new NotFoundError(
                            'Không tìm thấy đơn hàng'
                        );
                    }

                    if (order.status === nextStatus) {

                        return {

                            order: this.serialize(order),

                            isUpdated: false
                        };
                    }

                    if (!canTransitionOrder(
                        order.status,
                        nextStatus
                    )) {

                        throw new ConflictError(

                            'Không thể chuyển trạng thái đơn hàng',

                            ERROR_CODES.INVALID_ORDER_TRANSITION
                        );
                    }

                    switch (nextStatus) {

                        // ==========================
                        // CONFIRMED
                        // ==========================

                        case ORDER_STATUS.CONFIRMED:

                            order.confirmedAt =
                                new Date();

                            break;

                        // ==========================
                        // PACKED
                        // ==========================

                        case ORDER_STATUS.PACKED:

                            if (

                                ![
                                    'COD',
                                    'BANK_TRANSFER'
                                ].includes(
                                    order.paymentMethod
                                ) ||

                                ![
                                    ORDER_PAYMENT_STATUS.UNPAID,

                                    ORDER_PAYMENT_STATUS.PAID

                                ].includes(order.paymentStatus) ||

                                (
                                    order.paymentMethod ===
                                    'BANK_TRANSFER' &&

                                    order.paymentStatus !==
                                    ORDER_PAYMENT_STATUS.PAID
                                )
                            ) {

                                throw new ConflictError(
                                    'Đơn hàng chưa đủ điều kiện thanh toán để xuất giao'
                                );
                            }

                            // Đóng gói xong:
                            // mở đơn cho Shipper tự nhận.

                            await deliveryService.transitionStatus(

                                order._id,

                                DELIVERY_STATUS.AVAILABLE,

                                {},

                                { session }
                            );

                            // Không trừ kho tại đây.

                            break;

                        // ==========================
                        // COMPLETED
                        // ==========================

                        case ORDER_STATUS.COMPLETED:

                            if (

                                order.paymentStatus !==

                                ORDER_PAYMENT_STATUS.PAID
                            ) {

                                throw new ConflictError(
                                    'Đơn hàng chưa thanh toán'
                                );
                            }

                            // Xác nhận voucher đã sử dụng.

                            if (order.voucherId) {

                                const result =
                                    await VoucherUsage.updateOne(

                                        {
                                            orderId: order._id,

                                            voucherId:
                                                order.voucherId,

                                            status: 'RESERVED'
                                        },

                                        {
                                            $set: {

                                                status: 'USED',

                                                usedAt: new Date()
                                            }
                                        },

                                        { session }
                                    );

                                if (!result.modifiedCount) {

                                    throw new ConflictError(
                                        'Dữ liệu voucher không hợp lệ'
                                    );
                                }
                            }

                            // Cập nhật số lượng sản phẩm đã bán.

                            for (const item of order.items) {

                                await Product.updateOne(

                                    {
                                        _id: item.productId
                                    },

                                    {
                                        $inc: {

                                            soldCount:
                                                item.quantity
                                        }
                                    },

                                    { session }
                                );
                            }

                            order.completedAt =
                                new Date();

                            break;
                    }

                    const previousStatus =
                        order.status;

                    order.status =
                        nextStatus;

                    await order.save({ session });

                    // ==========================
                    // AUDIT LOG
                    // ==========================

                    await AuditLog.create([{

                        userId: actor.id,

                        role: actor.role,

                        action: 'ORDER_STATUS_UPDATE',

                        resource: 'Order',

                        resourceId: order._id,

                        oldData: {

                            status: previousStatus
                        },

                        newData: {

                            status: nextStatus
                        },

                        status: 'SUCCESS'

                    }], { session });

                    return {

                        order: this.serialize(order),

                        isUpdated: true
                    };
                }
            );

        // Realtime sau transaction commit.

        if (result.isUpdated) {

            await publishOrderRealtime(
                orderId
            );
        }

        return result.order;
    }
    // ==========================
    // CONFIRM RETURNED GOODS
    // ==========================

    // ==========================================
    // CONFIRM RETURNED GOODS
    // ==========================================

    async confirmReturnedGoods(
        orderId,
        data,
        actor
    ) {

        this.assertManager(actor);

        if (data.goodsReceived !== true) {

            throw new BadRequestError(
                'Phải xác nhận đã nhận lại hàng thực tế'
            );
        }

        const result =
            await mongoose.connection.transaction(

                async session => {

                    const order =
                        await Order.findById(orderId)

                            .session(session)

                            .exec();

                    if (!order) {

                        throw new NotFoundError(
                            'Không tìm thấy đơn hàng'
                        );
                    }

                    // Idempotency.

                    if (

                        order.status ===

                        ORDER_STATUS.RETURNED
                    ) {

                        return {

                            order: this.serialize(order),

                            isUpdated: false
                        };
                    }

                    if (![

                        ORDER_STATUS.SHIPPING,

                        ORDER_STATUS.DELIVERED,

                        ORDER_STATUS.COMPLETED

                    ].includes(order.status)) {

                        throw new ConflictError(
                            'Đơn hàng không đủ điều kiện hoàn hàng'
                        );
                    }

                    // Đơn COD đã giao thành công
                    // phải đối soát tiền trước khi hoàn hàng.

                    if (

                        order.status ===
                        ORDER_STATUS.DELIVERED &&

                        order.paymentMethod === 'COD' &&

                        order.paymentStatus !==
                        ORDER_PAYMENT_STATUS.PAID
                    ) {

                        throw new ConflictError(
                            'Cần đối soát tiền COD trước khi xác nhận hàng hoàn'
                        );
                    }

                    const previousStatus =
                        order.status;

                    // ==========================
                    // FAILED DELIVERY RETURN
                    // ==========================

                    if (

                        previousStatus ===

                        ORDER_STATUS.SHIPPING
                    ) {

                        await deliveryService.confirmFailedReturn(

                            order._id,

                            { session }
                        );
                    }

                    // ==========================
                    // RESTORE INVENTORY
                    // ==========================

                    for (const item of order.items) {

                        await this.changeInventory({

                            order,

                            item,

                            type: 'RETURN',

                            actorId: actor.id,

                            session
                        });

                        // Giảm soldCount nếu đơn
                        // đã hoàn thành trước đó.

                        if (

                            previousStatus ===

                            ORDER_STATUS.COMPLETED
                        ) {

                            const result =
                                await Product.updateOne(

                                    {
                                        _id: item.productId,

                                        soldCount: {

                                            $gte: item.quantity
                                        }
                                    },

                                    {
                                        $inc: {

                                            soldCount:
                                                -item.quantity
                                        }
                                    },

                                    { session }
                                );

                            if (!result.modifiedCount) {

                                throw new ConflictError(
                                    'Dữ liệu số lượng đã bán không nhất quán'
                                );
                            }
                        }
                    }

                    // ==========================
                    // RELEASE RESERVED VOUCHER
                    // ==========================

                    if (

                        previousStatus !==

                        ORDER_STATUS.COMPLETED
                    ) {

                        await this.releaseVoucher(

                            order,

                            session
                        );
                    }

                    // ==========================
                    // CANCEL PENDING PAYMENT
                    // ==========================

                    await paymentService.cancelPendingPayment(

                        order._id,

                        { session }
                    );

                    // ==========================
                    // UPDATE ORDER
                    // ==========================

                    order.status =
                        ORDER_STATUS.RETURNED;

                    await order.save({ session });

                    // ==========================
                    // AUDIT LOG
                    // ==========================

                    await AuditLog.create([{

                        userId: actor.id,

                        role: actor.role,

                        action: 'ORDER_RETURN',

                        resource: 'Order',

                        resourceId: order._id,

                        description:

                            data.reason ||

                            'Xác nhận đã nhận lại hàng',

                        oldData: {

                            status: previousStatus
                        },

                        newData: {

                            status:
                                ORDER_STATUS.RETURNED
                        },

                        status: 'SUCCESS'

                    }], { session });

                    return {

                        order: this.serialize(order),

                        isUpdated: true
                    };
                }
            );

        if (result.isUpdated) {

            await publishOrderRealtime(
                orderId
            );
        }

        return result.order;
    }
}

module.exports = new OrderService();
