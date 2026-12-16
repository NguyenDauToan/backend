'use strict';

const BaseRepository = require('./base');

const {
    Category
} = require('../models');

const {
    escapeRegex
} = require('../utils/sanitize');

class CategoryRepository extends BaseRepository {
    constructor() {
        super(Category);
    }

    async findActiveById(id, options = {}) {
        return this.findOne(
            {
                _id: id,

                isActive: true,

                deletedAt: null
            },
            options
        );
    }

    async findBySlug(slug, options = {}) {
        return this.findOne(
            {
                slug,

                isActive: true,

                deletedAt: null
            },
            options
        );
    }

    async slugExists(slug, options = {}) {
        return this.exists(
            { slug },
            options
        );
    }

    async findRootCategories(options = {}) {
        return this.findMany(
            {
                parentId: null,

                isActive: true,

                deletedAt: null
            },
            {
                ...options,

                limit: options.limit ?? 100,

                sort: {
                    sortOrder: 1,
                    name: 1,
                    _id: 1
                }
            }
        );
    }

    async findChildren(parentId, options = {}) {
        return this.findMany(
            {
                parentId,

                isActive: true,

                deletedAt: null
            },
            {
                ...options,

                limit: options.limit ?? 100,

                sort: {
                    sortOrder: 1,
                    name: 1,
                    _id: 1
                }
            }
        );
    }

    async findActiveCategories(options = {}) {
        const query = Category.find({
            isActive: true,

            deletedAt: null
        })
            .select(
                '_id name slug image parentId sortOrder'
            )
            .sort({
                sortOrder: 1,
                name: 1,
                _id: 1
            })
            .limit(1001)
            .session(options.session || null)
            .lean();

        const categories = await query.exec();

        if (categories.length > 1000) {
            throw new Error(
                'Category tree exceeds supported size'
            );
        }

        return categories;
    }

    async hasChildren(categoryId, options = {}) {
        return this.exists(
            {
                parentId: categoryId,

                deletedAt: null
            },
            options
        );
    }

    async findCategories(query = {}, options = {}) {
        const {
            page = 1,
            limit = 20,
            search,
            isActive
        } = query;

        const filter = {
            deletedAt: null
        };

        if (typeof isActive === 'boolean') {
            filter.isActive = isActive;
        }

        if (search?.trim()) {
            filter.name = {
                $regex: escapeRegex(
                    search.trim().slice(0, 100)
                ),

                $options: 'i'
            };
        }

        return this.paginate(
            filter,
            {
                ...options,

                page,

                limit,

                sort: {
                    sortOrder: 1,
                    name: 1,
                    _id: 1
                }
            }
        );
    }

    async updateCategory(id, data, options = {}) {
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

    async softDelete(id, options = {}) {
        return this.updateOne(
            {
                _id: id,

                deletedAt: null
            },
            {
                $set: {
                    isActive: false,

                    deletedAt: new Date()
                }
            },
            options
        );
    }
}

module.exports = new CategoryRepository();