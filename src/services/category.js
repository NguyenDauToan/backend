'use strict';

const mongoose = require('mongoose');

const {
    category: categoryRepository,
    product: productRepository
} = require('../repositories');

const {
    Category
} = require('../models');

const {
    ROLES,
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

const cache = require('../cache');

const CACHE_NAMESPACE = 'catalog';
const CACHE_TTL = 1800;
const MAX_CATEGORY_DEPTH = 5;

class CategoryService {

    assertManager(actor) {
        if (!actor || actor.role !== ROLES.MANAGER) {
            throw new ForbiddenError(
                'Bạn không có quyền quản lý danh mục'
            );
        }
    }

    async generateUniqueSlug(name, options = {}) {
        const baseSlug = createSlug(name);

        if (!baseSlug) {
            throw new BadRequestError(
                'Tên danh mục không hợp lệ'
            );
        }

        let slug = baseSlug;

        for (let attempt = 1; attempt <= 100; attempt++) {
            const exists =
                await categoryRepository.slugExists(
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
            'Không thể tạo slug danh mục'
        );
    }

    // ==========================
    // VALIDATE PARENT
    // ==========================

    async validateParent(
        parentId,
        categoryId = null,
        options = {}
    ) {
        if (!parentId) {
            return;
        }

        const visited = new Set();

        let currentId = parentId;
        let depth = 1;

        while (currentId) {
            const id = String(currentId);

            if (
                id === String(categoryId) ||
                visited.has(id)
            ) {
                throw new BadRequestError(
                    'Cấu trúc danh mục bị lặp'
                );
            }

            visited.add(id);

            depth++;

            if (depth > MAX_CATEGORY_DEPTH) {
                throw new BadRequestError(
                    'Danh mục không được vượt quá 5 cấp'
                );
            }

            const parent =
                await categoryRepository.findActiveById(
                    currentId,
                    options
                );

            if (!parent) {
                throw new NotFoundError(
                    'Danh mục cha không tồn tại hoặc đã bị ẩn',
                    ERROR_CODES.CATEGORY_NOT_FOUND
                );
            }

            currentId = parent.parentId;
        }
    }

    // ==========================
    // BUILD CATEGORY TREE
    // ==========================

    buildTree(categories) {
        const map = new Map();
        const roots = [];

        for (const category of categories) {
            map.set(
                String(category._id),
                {
                    ...category,
                    children: []
                }
            );
        }

        for (const category of map.values()) {
            if (!category.parentId) {
                roots.push(category);

                continue;
            }

            const parent = map.get(
                String(category.parentId)
            );

            if (parent) {
                parent.children.push(category);
            }
        }

        return roots;
    }

    // ==========================
    // PUBLIC CATEGORY TREE
    // ==========================

    async getCategoryTree() {
        return cache.rememberVersioned(
            CACHE_NAMESPACE,

            CACHE_KEYS.categoryTree(),

            CACHE_TTL,

            async () => {
                const categories =
                    await categoryRepository.findActiveCategories();

                return this.buildTree(categories);
            }
        );
    }

    // ==========================
    // GET CATEGORY
    // ==========================

    async getCategoryById(categoryId) {
        return cache.rememberVersioned(
            CACHE_NAMESPACE,

            CACHE_KEYS.category(categoryId),

            CACHE_TTL,

            async () => {
                const category =
                    await categoryRepository.findActiveById(
                        categoryId
                    );

                if (!category) {
                    throw new NotFoundError(
                        'Không tìm thấy danh mục',
                        ERROR_CODES.CATEGORY_NOT_FOUND
                    );
                }

                return category;
            }
        );
    }

    async getCategoryBySlug(slug) {
        const category =
            await categoryRepository.findBySlug(
                slug
            );

        if (!category) {
            throw new NotFoundError(
                'Không tìm thấy danh mục',
                ERROR_CODES.CATEGORY_NOT_FOUND
            );
        }

        return category;
    }

    // ==========================
    // ADMIN CATEGORY LIST
    // ==========================

    async getCategories(query, actor) {
        this.assertManager(actor);

        return categoryRepository.findCategories(
            query
        );
    }

    // ==========================
    // CREATE CATEGORY
    // ==========================

    async createCategory(data, actor) {
        this.assertManager(actor);

        const category =
            await mongoose.connection.transaction(
                async session => {
                    await this.validateParent(
                        data.parentId,
                        null,
                        { session }
                    );

                    const slug =
                        await this.generateUniqueSlug(
                            data.name,
                            { session }
                        );

                    return categoryRepository.create(
                        {
                            name: data.name,
                            slug,
                            description: data.description,
                            image: data.image,
                            parentId: data.parentId || null,
                            sortOrder: data.sortOrder ?? 0,
                            isActive: data.isActive ?? true
                        },
                        { session }
                    );
                }
            );

        await cache.invalidate(CACHE_NAMESPACE);

        return category;
    }

    // ==========================
    // UPDATE CATEGORY
    // ==========================

    async updateCategory(categoryId, data, actor) {
        this.assertManager(actor);

        const category =
            await mongoose.connection.transaction(
                async session => {
                    const current =
                        await categoryRepository.findOne(
                            {
                                _id: categoryId,
                                deletedAt: null
                            },
                            { session }
                        );

                    if (!current) {
                        throw new NotFoundError(
                            'Không tìm thấy danh mục',
                            ERROR_CODES.CATEGORY_NOT_FOUND
                        );
                    }

                    const update = {};

                    for (const field of [
                        'name',
                        'description',
                        'image',
                        'parentId',
                        'sortOrder',
                        'isActive'
                    ]) {
                        if (data[field] !== undefined) {
                            update[field] = data[field];
                        }
                    }

                    if (
                        data.parentId !== undefined &&
                        String(data.parentId) !==
                        String(current.parentId)
                    ) {
                        const hasChildren =
                            await categoryRepository.hasChildren(
                                categoryId,
                                { session }
                            );

                        if (hasChildren) {
                            throw new ConflictError(
                                'Chưa hỗ trợ di chuyển danh mục có danh mục con'
                            );
                        }

                        await this.validateParent(
                            data.parentId,
                            categoryId,
                            { session }
                        );
                    }

                    if (data.isActive === false) {
                        const activeChild =
                            await Category.exists({
                                parentId: categoryId,
                                isActive: true,
                                deletedAt: null
                            }).session(session);

                        const productCount =
                            await productRepository.countByCategory(
                                categoryId,
                                { session }
                            );

                        if (activeChild || productCount > 0) {
                            throw new ConflictError(
                                'Danh mục vẫn chứa danh mục con hoặc sản phẩm'
                            );
                        }
                    }

                    if (data.isActive === true) {
                        await this.validateParent(
                            data.parentId !== undefined
                                ? data.parentId
                                : current.parentId,
                            categoryId,
                            { session }
                        );
                    }

                    if (!Object.keys(update).length) {
                        return current;
                    }

                    return categoryRepository.updateCategory(
                        categoryId,
                        update,
                        { session }
                    );
                }
            );

        await cache.invalidate(CACHE_NAMESPACE);

        return category;
    }

    // ==========================
    // DELETE CATEGORY
    // ==========================

    async deleteCategory(categoryId, actor) {
        this.assertManager(actor);

        await mongoose.connection.transaction(
            async session => {
                const category =
                    await categoryRepository.findOne(
                        {
                            _id: categoryId,
                            deletedAt: null
                        },
                        { session }
                    );

                if (!category) {
                    throw new NotFoundError(
                        'Không tìm thấy danh mục',
                        ERROR_CODES.CATEGORY_NOT_FOUND
                    );
                }

                const hasChildren =
                    await categoryRepository.hasChildren(
                        categoryId,
                        { session }
                    );

                if (hasChildren) {
                    throw new ConflictError(
                        'Danh mục vẫn còn danh mục con'
                    );
                }

                const productCount =
                    await productRepository.countByCategory(
                        categoryId,
                        { session }
                    );

                if (productCount > 0) {
                    throw new ConflictError(
                        'Danh mục vẫn còn sản phẩm'
                    );
                }

                await categoryRepository.softDelete(
                    categoryId,
                    { session }
                );
            }
        );

        await cache.invalidate(CACHE_NAMESPACE);

        return {
            deleted: true,
            categoryId: String(categoryId)
        };
    }
}

module.exports = new CategoryService();