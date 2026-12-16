'use strict';

const mongoose = require('mongoose');

const {
    Product,
    ProductVariant,
    Inventory
} = require('../models');

const {
    product: productRepository,
    category: categoryRepository
} = require('../repositories');

const {
    ROLES,
    PRODUCT_STATUS,
    ERROR_CODES,
    CACHE_KEYS
} = require('../constants');

const {
    BadRequestError,
    NotFoundError,
    ConflictError,
    ForbiddenError
} = require('../errors');

const {
    createSlug,
    createSlugWithSuffix
} = require('../utils/slug');

const {
    escapeRegex
} = require('../utils/sanitize');

const cache = require('../cache');

const CACHE_NAMESPACE = 'catalog';

const CACHE_TTL = {
    DETAIL: 300,
    LIST: 120,
    FEATURED: 120,
    SEARCH: 60
};

class ProductService {

    // ==========================
    // HELPERS
    // ==========================

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền quản lý sản phẩm'
            );
        }
    }

    assertPrice(price, originalPrice) {
        if (
            !Number.isSafeInteger(price) ||
            price < 0
        ) {
            throw new BadRequestError(
                'Giá bán không hợp lệ'
            );
        }

        if (
            originalPrice !== undefined &&
            originalPrice !== null &&
            (
                !Number.isSafeInteger(originalPrice) ||
                originalPrice < price
            )
        ) {
            throw new BadRequestError(
                'Giá gốc không được nhỏ hơn giá bán'
            );
        }
    }

    async assertCategory(categoryId, options = {}) {
        const category =
            await categoryRepository.findActiveById(
                categoryId,
                options
            );

        if (!category) {
            throw new NotFoundError(
                'Danh mục không tồn tại hoặc đã bị ẩn',
                ERROR_CODES.CATEGORY_NOT_FOUND
            );
        }

        return category;
    }

    async generateUniqueSlug(name, options = {}) {
        const baseSlug = createSlug(name);

        if (!baseSlug) {
            throw new BadRequestError(
                'Tên sản phẩm không hợp lệ'
            );
        }

        let slug = baseSlug;

        for (let attempt = 1; attempt <= 100; attempt++) {
            const exists =
                await productRepository.slugExists(
                    slug,
                    options
                );

            if (!exists) {
                return slug;
            }

            slug = createSlugWithSuffix(
                baseSlug,
                attempt + 1
            );
        }

        throw new ConflictError(
            'Không thể tạo slug sản phẩm'
        );
    }

    validateVariants(variants, hasVariants) {
        if (
            !Array.isArray(variants) ||
            variants.length < 1 ||
            variants.length > 50
        ) {
            throw new BadRequestError(
                'Sản phẩm phải có từ 1 đến 50 biến thể'
            );
        }

        if (!hasVariants && variants.length !== 1) {
            throw new BadRequestError(
                'Sản phẩm đơn chỉ được có một biến thể'
            );
        }

        const skus = new Set();

        let defaultCount = 0;

        const normalized = variants.map(variant => {
            this.assertPrice(
                variant.price,
                variant.originalPrice
            );

            const sku = String(
                variant.sku || ''
            ).trim().toUpperCase();

            if (!sku || skus.has(sku)) {
                throw new ConflictError(
                    'SKU không hợp lệ hoặc bị trùng',
                    ERROR_CODES.SKU_ALREADY_EXISTS
                );
            }

            skus.add(sku);

            if (variant.isDefault === true) {
                defaultCount++;
            }

            return {
                sku,
                name: variant.name,
                attributes: variant.attributes || {},
                price: variant.price,
                originalPrice: variant.originalPrice,
                costPrice: variant.costPrice,
                image: variant.image,
                barcode: variant.barcode,
                weight: variant.weight,
                isDefault: variant.isDefault === true,
                isActive: variant.isActive !== false
            };
        });

        if (defaultCount > 1) {
            throw new BadRequestError(
                'Chỉ được có một biến thể mặc định'
            );
        }

        const activeVariants = normalized.filter(
            variant => variant.isActive
        );

        if (!activeVariants.length) {
            throw new BadRequestError(
                'Phải có ít nhất một biến thể đang hoạt động'
            );
        }

        if (defaultCount === 0) {
            activeVariants[0].isDefault = true;
        }

        if (
            normalized.some(
                variant =>
                    variant.isDefault &&
                    !variant.isActive
            )
        ) {
            throw new BadRequestError(
                'Biến thể mặc định phải đang hoạt động'
            );
        }

        return normalized;
    }

    // ==========================
    // PUBLIC PRODUCT LIST
    // ==========================

    async getProducts(query = {}) {
        const key = query.search
            ? CACHE_KEYS.search(query)
            : CACHE_KEYS.productList(query);

        const ttl = query.search
            ? CACHE_TTL.SEARCH
            : CACHE_TTL.LIST;

        return cache.rememberVersioned(
            CACHE_NAMESPACE,

            key,

            ttl,

            () => productRepository.findProducts(
                query
            )
        );
    }

    // ==========================
    // PRODUCT DETAIL
    // ==========================

    async getProductById(productId) {
        return cache.rememberVersioned(
            CACHE_NAMESPACE,

            CACHE_KEYS.product(productId),

            CACHE_TTL.DETAIL,

            async () => {
                const product =
                    await productRepository.findActiveById(
                        productId
                    );

                if (!product) {
                    throw new NotFoundError(
                        'Không tìm thấy sản phẩm',
                        ERROR_CODES.PRODUCT_NOT_FOUND
                    );
                }

                const variants =
                    await productRepository.findVariants(
                        productId
                    );

                return {
                    ...product,
                    variants
                };
            }
        );
    }

    async getProductBySlug(slug) {
        return cache.rememberVersioned(
            CACHE_NAMESPACE,

            CACHE_KEYS.productBySlug(slug),

            CACHE_TTL.DETAIL,

            async () => {
                const product =
                    await productRepository.findBySlug(
                        slug
                    );

                if (!product) {
                    throw new NotFoundError(
                        'Không tìm thấy sản phẩm',
                        ERROR_CODES.PRODUCT_NOT_FOUND
                    );
                }

                const variants =
                    await productRepository.findVariants(
                        product._id
                    );

                return {
                    ...product,
                    variants
                };
            }
        );
    }

    // ==========================
    // FEATURED PRODUCTS
    // ==========================

    async getFeaturedProducts(limit = 10) {
        this.assertLimit(limit);

        return cache.rememberVersioned(
            CACHE_NAMESPACE,

            CACHE_KEYS.featuredProducts({ limit }),

            CACHE_TTL.FEATURED,

            () => productRepository.findFeaturedProducts(
                limit
            )
        );
    }

    // ==========================
    // BEST SELLING
    // ==========================

    async getBestSellingProducts(limit = 10) {
        this.assertLimit(limit);

        return cache.rememberVersioned(
            CACHE_NAMESPACE,

            `best-selling:${limit}`,

            CACHE_TTL.LIST,

            () => productRepository.findBestSellingProducts(
                limit
            )
        );
    }

    // ==========================
    // RELATED PRODUCTS
    // ==========================

    async getRelatedProducts(productId, limit = 10) {
        this.assertLimit(limit);

        const product =
            await this.getProductById(productId);

        return cache.rememberVersioned(
            CACHE_NAMESPACE,

            `related:${productId}:${limit}`,

            CACHE_TTL.LIST,

            () => productRepository.findRelatedProducts(
                productId,
                product.categoryId,
                limit
            )
        );
    }

    assertLimit(limit) {
        if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            throw new BadRequestError(
                'Giới hạn sản phẩm không hợp lệ'
            );
        }
    }

    // ==========================
    // ADMIN PRODUCT LIST
    // ==========================

    async getAdminProducts(query = {}, actor) {
        this.assertManager(actor);

        const filter = {
            deletedAt: null
        };

        if (query.status) {
            filter.status = query.status;
        }

        if (query.categoryId) {
            filter.categoryId = query.categoryId;
        }

        if (query.search?.trim()) {
            const keyword = escapeRegex(
                query.search.trim().slice(0, 100)
            );

            filter.name = {
                $regex: keyword,
                $options: 'i'
            };
        }

        return productRepository.paginate(
            filter,
            {
                page: query.page ?? 1,
                limit: query.limit ?? 20,

                sort: {
                    createdAt: -1,
                    _id: -1
                }
            }
        );
    }

    // ==========================
    // CREATE PRODUCT
    // ==========================

    async createProduct(data, actor) {
        this.assertManager(actor);

        const hasVariants =
            data.hasVariants === true;

        const variants =
            this.validateVariants(
                data.variants,
                hasVariants
            );

        let result;

        try {
            result =
                await mongoose.connection.transaction(
                    async session => {
                        await this.assertCategory(
                            data.categoryId,
                            { session }
                        );

                        const slug =
                            await this.generateUniqueSlug(
                                data.name,
                                { session }
                            );

                        const defaultVariant =
                            variants.find(
                                variant => variant.isDefault
                            );

                        const product =
                            await productRepository.create(
                                {
                                    name: data.name,
                                    slug,
                                    categoryId: data.categoryId,
                                    description: data.description,
                                    shortDescription: data.shortDescription,
                                    thumbnail: data.thumbnail,
                                    images: data.images || [],

                                    price: defaultVariant.price,

                                    originalPrice:
                                        defaultVariant.originalPrice,

                                    brand: data.brand,
                                    tags: data.tags || [],

                                    specifications:
                                        data.specifications || {},

                                    hasVariants,

                                    isFeatured:
                                        data.isFeatured === true,

                                    status:
                                        data.status ||
                                        PRODUCT_STATUS.DRAFT,

                                    createdBy: actor.id
                                },
                                { session }
                            );

                        const createdVariants =
                            await productRepository.createVariants(
                                product._id,
                                variants,
                                { session }
                            );

                        return {
                            productId: String(product._id),

                            variantIds: createdVariants.map(
                                variant => String(variant._id)
                            )
                        };
                    }
                );

        } catch (error) {
            this.handleDuplicateError(error);
        }

        await cache.invalidate(CACHE_NAMESPACE);

        return result;
    }

    // ==========================
    // UPDATE PRODUCT
    // ==========================

    async updateProduct(productId, data, actor) {
        this.assertManager(actor);

        const product =
            await mongoose.connection.transaction(
                async session => {
                    const current =
                        await productRepository.findOne(
                            {
                                _id: productId,
                                deletedAt: null
                            },
                            { session }
                        );

                    if (!current) {
                        throw new NotFoundError(
                            'Không tìm thấy sản phẩm',
                            ERROR_CODES.PRODUCT_NOT_FOUND
                        );
                    }

                    const update = {};

                    for (const field of [
                        'name',
                        'categoryId',
                        'description',
                        'shortDescription',
                        'thumbnail',
                        'images',
                        'brand',
                        'tags',
                        'specifications',
                        'isFeatured',
                        'status'
                    ]) {
                        if (data[field] !== undefined) {
                            update[field] = data[field];
                        }
                    }

                    if (
                        data.price !== undefined ||
                        data.originalPrice !== undefined
                    ) {
                        throw new BadRequestError(
                            'Vui lòng cập nhật giá tại biến thể sản phẩm'
                        );
                    }

                    if (
                        data.categoryId ||
                        data.status === PRODUCT_STATUS.ACTIVE
                    ) {
                        await this.assertCategory(
                            data.categoryId ||
                            current.categoryId,
                            { session }
                        );
                    }

                    if (!Object.keys(update).length) {
                        return current;
                    }

                    return productRepository.updateProduct(
                        productId,
                        update,
                        { session }
                    );
                }
            );

        await cache.invalidate(CACHE_NAMESPACE);

        return product;
    }

    // ==========================
    // CREATE VARIANT
    // ==========================

    async createVariant(productId, data, actor) {
        this.assertManager(actor);

        this.assertPrice(
            data.price,
            data.originalPrice
        );

        let result;

        try {
            result =
                await mongoose.connection.transaction(
                    async session => {
                        const product =
                            await Product.findOne({
                                _id: productId,
                                deletedAt: null
                            }).session(session);

                        if (!product) {
                            throw new NotFoundError(
                                'Không tìm thấy sản phẩm',
                                ERROR_CODES.PRODUCT_NOT_FOUND
                            );
                        }

                        if (!product.hasVariants) {
                            throw new BadRequestError(
                                'Sản phẩm này không hỗ trợ nhiều biến thể'
                            );
                        }

                        // Ghi vao Product de tao xung dot
                        // neu hai transaction cung them variant.
                        await Product.updateOne(
                            { _id: productId },
                            { $inc: { __v: 1 } },
                            { session }
                        );

                        const count =
                            await ProductVariant.countDocuments({
                                productId
                            }).session(session);

                        if (count >= 50) {
                            throw new ConflictError(
                                'Sản phẩm đã đạt giới hạn biến thể'
                            );
                        }

                        if (data.isDefault === true) {
                            throw new BadRequestError(
                                'Hãy thêm biến thể trước rồi đổi biến thể mặc định'
                            );
                        }

                        const variant = new ProductVariant({
                            productId,

                            sku: data.sku.trim().toUpperCase(),

                            name: data.name,
                            attributes: data.attributes || {},
                            price: data.price,
                            originalPrice: data.originalPrice,
                            costPrice: data.costPrice,
                            image: data.image,
                            barcode: data.barcode,
                            weight: data.weight,

                            isDefault: false,

                            isActive: data.isActive !== false
                        });

                        await variant.save({ session });

                        return {
                            variantId: String(variant._id),
                            productId: String(productId)
                        };
                    }
                );

        } catch (error) {
            this.handleDuplicateError(error);
        }

        await cache.invalidate(CACHE_NAMESPACE);

        return result;
    }

    // ==========================
    // UPDATE VARIANT
    // ==========================

    async updateVariant(
        productId,
        variantId,
        data,
        actor
    ) {
        this.assertManager(actor);

        let result;

        try {
            result =
                await mongoose.connection.transaction(
                    async session => {
                        const product =
                            await Product.findOne({
                                _id: productId,
                                deletedAt: null
                            }).session(session);

                        if (!product) {
                            throw new NotFoundError(
                                'Không tìm thấy sản phẩm',
                                ERROR_CODES.PRODUCT_NOT_FOUND
                            );
                        }

                        await Product.updateOne(
                            { _id: productId },
                            { $inc: { __v: 1 } },
                            { session }
                        );

                        const variant =
                            await ProductVariant.findOne({
                                _id: variantId,
                                productId
                            })
                                .select('+costPrice')
                                .session(session);

                        if (!variant) {
                            throw new NotFoundError(
                                'Không tìm thấy biến thể',
                                ERROR_CODES.PRODUCT_VARIANT_NOT_FOUND
                            );
                        }

                        const price =
                            data.price ?? variant.price;

                        const originalPrice =
                            data.originalPrice !== undefined
                                ? data.originalPrice
                                : variant.originalPrice;

                        this.assertPrice(
                            price,
                            originalPrice
                        );

                        if (
                            variant.isDefault &&
                            (
                                data.isActive === false ||
                                data.isDefault === false
                            )
                        ) {
                            throw new BadRequestError(
                                'Hãy chọn biến thể mặc định khác trước'
                            );
                        }

                        const update = {};

                        for (const field of [
                            'sku',
                            'name',
                            'attributes',
                            'price',
                            'originalPrice',
                            'costPrice',
                            'image',
                            'barcode',
                            'weight',
                            'isActive'
                        ]) {
                            if (data[field] !== undefined) {
                                update[field] = data[field];
                            }
                        }

                        if (update.sku !== undefined) {
                            update.sku =
                                update.sku.trim().toUpperCase();
                        }

                        if (
                            data.isDefault === true &&
                            !variant.isDefault
                        ) {
                            const active =
                                data.isActive ??
                                variant.isActive;

                            if (!active) {
                                throw new BadRequestError(
                                    'Biến thể mặc định phải đang hoạt động'
                                );
                            }

                            await ProductVariant.updateMany(
                                {
                                    productId,
                                    isDefault: true
                                },
                                {
                                    $set: {
                                        isDefault: false
                                    }
                                },
                                { session }
                            );

                            update.isDefault = true;
                        }

                        if (Object.keys(update).length) {
                            await ProductVariant.updateOne(
                                {
                                    _id: variantId,
                                    productId
                                },
                                {
                                    $set: update
                                },
                                {
                                    session,
                                    runValidators: true
                                }
                            );
                        }

                        const defaultVariant =
                            await ProductVariant.findOne({
                                productId,
                                isDefault: true,
                                isActive: true
                            }).session(session);

                        if (!defaultVariant) {
                            throw new ConflictError(
                                'Sản phẩm không có biến thể mặc định hợp lệ'
                            );
                        }

                        const priceUpdate = {
                            $set: {
                                price: defaultVariant.price
                            }
                        };

                        if (
                            defaultVariant.originalPrice != null
                        ) {
                            priceUpdate.$set.originalPrice =
                                defaultVariant.originalPrice;
                        } else {
                            priceUpdate.$unset = {
                                originalPrice: 1
                            };
                        }

                        await Product.updateOne(
                            { _id: productId },
                            priceUpdate,
                            {
                                session,
                                runValidators: true
                            }
                        );

                        return {
                            updated: true,
                            productId: String(productId),
                            variantId: String(variantId)
                        };
                    }
                );

        } catch (error) {
            this.handleDuplicateError(error);
        }

        await cache.invalidate(CACHE_NAMESPACE);

        return result;
    }

    // ==========================
    // DELETE PRODUCT
    // ==========================

    async deleteProduct(productId, actor) {
        this.assertManager(actor);

        await mongoose.connection.transaction(
            async session => {
                const product =
                    await productRepository.findOne(
                        {
                            _id: productId,
                            deletedAt: null
                        },
                        { session }
                    );

                if (!product) {
                    throw new NotFoundError(
                        'Không tìm thấy sản phẩm',
                        ERROR_CODES.PRODUCT_NOT_FOUND
                    );
                }

                const reservedInventory =
                    await Inventory.exists({
                        productId,

                        reservedQuantity: {
                            $gt: 0
                        }
                    }).session(session);

                if (reservedInventory) {
                    throw new ConflictError(
                        'Sản phẩm đang được giữ cho đơn hàng'
                    );
                }

                await productRepository.softDelete(
                    productId,
                    { session }
                );

                await ProductVariant.updateMany(
                    { productId },
                    {
                        $set: {
                            isActive: false
                        }
                    },
                    { session }
                );
            }
        );

        await cache.invalidate(CACHE_NAMESPACE);

        return {
            deleted: true,
            productId: String(productId)
        };
    }

    // ==========================
    // ERROR HANDLER
    // ==========================

    handleDuplicateError(error) {
        if (error.code === 11000) {
            if (error.keyPattern?.sku) {
                throw new ConflictError(
                    'SKU đã tồn tại',
                    ERROR_CODES.SKU_ALREADY_EXISTS
                );
            }

            throw new ConflictError(
                'Dữ liệu sản phẩm bị trùng',
                ERROR_CODES.PRODUCT_ALREADY_EXISTS
            );
        }

        throw error;
    }
}

module.exports = new ProductService();