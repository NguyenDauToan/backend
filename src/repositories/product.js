'use strict';

const BaseRepository = require('./base');

const {
    Product,
    ProductVariant
} = require('../models');

const {
    PRODUCT_STATUS
} = require('../constants');

const PRODUCT_LIST_FIELDS = [
    '_id',
    'name',
    'slug',
    'categoryId',
    'shortDescription',
    'thumbnail',
    'price',
    'originalPrice',
    'brand',
    'hasVariants',
    'soldCount',
    'averageRating',
    'reviewCount',
    'isFeatured',
    'createdAt'
].join(' ');

const PRODUCT_DETAIL_FIELDS = [
    PRODUCT_LIST_FIELDS,
    'description',
    'images',
    'tags',
    'specifications',
    'updatedAt'
].join(' ');

const VARIANT_PUBLIC_FIELDS = [
    '_id',
    'productId',
    'sku',
    'name',
    'attributes',
    'price',
    'originalPrice',
    'image',
    'weight',
    'isDefault',
    'isActive'
].join(' ');

class ProductRepository extends BaseRepository {
    constructor() {
        super(Product);
    }

    async findActiveById(id, options = {}) {
        return this.findOne(
            {
                _id: id,

                status: PRODUCT_STATUS.ACTIVE,

                deletedAt: null
            },
            {
                ...options,

                select: PRODUCT_DETAIL_FIELDS
            }
        );
    }

    async findBySlug(slug, options = {}) {
        return this.findOne(
            {
                slug,

                status: PRODUCT_STATUS.ACTIVE,

                deletedAt: null
            },
            {
                ...options,

                select: PRODUCT_DETAIL_FIELDS
            }
        );
    }

    async slugExists(slug, options = {}) {
        return this.exists(
            { slug },
            options
        );
    }

    async findProducts(query = {}, options = {}) {
        const {
            page = 1,
            limit = 20,
            search,
            categoryId,
            minPrice,
            maxPrice,
            isFeatured,
            sortBy = 'createdAt',
            sortOrder = 'desc'
        } = query;

        const filter = {
            deletedAt: null,

            status: PRODUCT_STATUS.ACTIVE
        };

        if (categoryId) {
            filter.categoryId = categoryId;
        }

        if (typeof isFeatured === 'boolean') {
            filter.isFeatured = isFeatured;
        }

        if (
            minPrice !== undefined ||
            maxPrice !== undefined
        ) {
            filter.price = {};

            if (minPrice !== undefined) {
                filter.price.$gte = minPrice;
            }

            if (maxPrice !== undefined) {
                filter.price.$lte = maxPrice;
            }
        }

        if (search?.trim()) {
            filter.$text = {
                $search: search.trim().slice(0, 100)
            };
        }

        const allowedSortFields = [
            'createdAt',
            'price',
            'soldCount',
            'averageRating',
            'name'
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

                select: PRODUCT_LIST_FIELDS,

                sort: {
                    [field]: direction,

                    _id: direction
                }
            }
        );
    }

    async findFeaturedProducts(
        limit = 10,
        options = {}
    ) {
        return this.findMany(
            {
                isFeatured: true,

                status: PRODUCT_STATUS.ACTIVE,

                deletedAt: null
            },
            {
                ...options,

                limit,

                select: PRODUCT_LIST_FIELDS,

                sort: {
                    soldCount: -1,

                    _id: -1
                }
            }
        );
    }

    async findBestSellingProducts(
        limit = 10,
        options = {}
    ) {
        return this.findMany(
            {
                status: PRODUCT_STATUS.ACTIVE,

                deletedAt: null
            },
            {
                ...options,

                limit,

                select: PRODUCT_LIST_FIELDS,

                sort: {
                    soldCount: -1,

                    _id: -1
                }
            }
        );
    }

    async findRelatedProducts(
        productId,
        categoryId,
        limit = 10,
        options = {}
    ) {
        return this.findMany(
            {
                _id: {
                    $ne: productId
                },

                categoryId,

                status: PRODUCT_STATUS.ACTIVE,

                deletedAt: null
            },
            {
                ...options,

                limit,

                select: PRODUCT_LIST_FIELDS,

                sort: {
                    soldCount: -1,

                    _id: -1
                }
            }
        );
    }

    async findVariants(productId, options = {}) {
        return ProductVariant.find({
            productId,

            isActive: true
        })
            .select(VARIANT_PUBLIC_FIELDS)
            .sort({
                isDefault: -1,

                price: 1,

                _id: 1
            })
            .limit(100)
            .session(options.session || null)
            .lean()
            .exec();
    }

    async findVariantById(id, options = {}) {
        return ProductVariant.findOne({
            _id: id,

            isActive: true
        })
            .select(VARIANT_PUBLIC_FIELDS)
            .session(options.session || null)
            .lean()
            .exec();
    }

    async findVariantBySKU(sku, options = {}) {
        return ProductVariant.findOne({
            sku: sku.trim().toUpperCase()
        })
            .select(VARIANT_PUBLIC_FIELDS)
            .session(options.session || null)
            .lean()
            .exec();
    }

    async findDefaultVariant(
        productId,
        options = {}
    ) {
        return ProductVariant.findOne({
            productId,

            isDefault: true,

            isActive: true
        })
            .select(VARIANT_PUBLIC_FIELDS)
            .session(options.session || null)
            .lean()
            .exec();
    }

    async createVariants(
        productId,
        variants,
        options = {}
    ) {
        const documents = variants.map(
            variant => ({
                ...variant,

                productId
            })
        );

        return ProductVariant.insertMany(
            documents,
            {
                ordered: true,

                session: options.session
            }
        );
    }

    async updateVariant(
        variantId,
        productId,
        data,
        options = {}
    ) {
        return ProductVariant.findOneAndUpdate(
            {
                _id: variantId,

                productId
            },
            {
                $set: data
            },
            {
                new: true,

                runValidators: true,

                session: options.session
            }
        )
            .select(VARIANT_PUBLIC_FIELDS)
            .lean()
            .exec();
    }

    async updateProduct(id, data, options = {}) {
        return this.updateOne(
            {
                _id: id,

                deletedAt: null
            },
            {
                $set: data
            },
            options
        );
    }

    async incrementSoldCount(
        productId,
        quantity,
        options = {}
    ) {
        if (
            !Number.isSafeInteger(quantity) ||
            quantity <= 0
        ) {
            throw new RangeError('Invalid quantity');
        }

        return Product.updateOne(
            {
                _id: productId
            },
            {
                $inc: {
                    soldCount: quantity
                }
            },
            {
                session: options.session
            }
        ).exec();
    }

    async incrementViewCount(
        productId,
        options = {}
    ) {
        return Product.updateOne(
            {
                _id: productId,

                deletedAt: null,

                status: PRODUCT_STATUS.ACTIVE
            },
            {
                $inc: {
                    viewCount: 1
                }
            },
            {
                session: options.session
            }
        ).exec();
    }

    async updateRating(
        productId,
        averageRating,
        reviewCount,
        options = {}
    ) {
        return this.updateOne(
            {
                _id: productId
            },
            {
                $set: {
                    averageRating,

                    reviewCount
                }
            },
            options
        );
    }

    async countByCategory(
        categoryId,
        options = {}
    ) {
        return this.count(
            {
                categoryId,

                deletedAt: null
            },
            options
        );
    }

    async softDelete(id, options = {}) {
        return this.updateOne(
            {
                _id: id,

                deletedAt: null
            },
            {
                $set: {
                    status: PRODUCT_STATUS.INACTIVE,

                    deletedAt: new Date()
                }
            },
            options
        );
    }
}

module.exports = new ProductRepository();