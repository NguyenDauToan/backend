'use strict';

class BaseRepository {
    constructor(model) {
        if (!model) {
            throw new Error('Model is required');
        }

        this.model = model;
    }

    applyOptions(query, options = {}) {
        const {
            select,
            sort,
            session,
            populate,
            lean = true
        } = options;

        if (select) {
            query.select(select);
        }

        if (sort) {
            query.sort(sort);
        }

        if (session) {
            query.session(session);
        }

        if (populate) {
            query.populate(populate);
        }

        if (lean) {
            query.lean();
        }

        return query;
    }

    async findById(id, options = {}) {
        const query = this.model.findById(id);

        return this.applyOptions(
            query,
            options
        ).exec();
    }

    async findOne(filter = {}, options = {}) {
        const query = this.model.findOne(filter);

        return this.applyOptions(
            query,
            options
        ).exec();
    }

    async findMany(filter = {}, options = {}) {
        const {
            skip = 0,
            limit = 20
        } = options;

        if (
            !Number.isSafeInteger(skip) ||
            skip < 0 ||
            skip > 10000
        ) {
            throw new RangeError('Invalid skip');
        }

        if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            throw new RangeError('Invalid limit');
        }

        const query = this.model
            .find(filter)
            .skip(skip)
            .limit(limit);

        return this.applyOptions(
            query,
            options
        ).exec();
    }

    async create(data, options = {}) {
        const document = new this.model(data);

        return document.save({
            session: options.session
        });
    }

    async updateById(id, update, options = {}) {
        return this.updateOne(
            { _id: id },
            update,
            options
        );
    }

    async updateOne(filter, update, options = {}) {
        this.assertFilter(filter);

        const query = this.model.findOneAndUpdate(
            filter,
            update,
            {
                new: true,
                runValidators: true,
                session: options.session
            }
        );

        return this.applyOptions(
            query,
            options
        ).exec();
    }

    async updateMany(filter, update, options = {}) {
        this.assertFilter(filter);

        return this.model.updateMany(
            filter,
            update,
            {
                runValidators: true,
                session: options.session
            }
        ).exec();
    }

    async deleteOne(filter, options = {}) {
        this.assertFilter(filter);

        return this.model.deleteOne(
            filter,
            {
                session: options.session
            }
        ).exec();
    }

    async count(filter = {}, options = {}) {
        const query = this.model.countDocuments(
            filter
        );

        if (options.session) {
            query.session(options.session);
        }

        return query.exec();
    }

    async exists(filter, options = {}) {
        const query = this.model.exists(filter);

        if (options.session) {
            query.session(options.session);
        }

        return Boolean(await query.exec());
    }

    async paginate(filter = {}, options = {}) {
        const {
            page = 1,
            limit = 20,
            sort = { createdAt: -1, _id: -1 },
            session
        } = options;

        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            throw new RangeError('Invalid pagination');
        }

        const skip = (page - 1) * limit;

        if (skip > 10000) {
            throw new RangeError(
                'Pagination offset exceeds limit'
            );
        }

        const findItems = () => this.findMany(
            filter,
            {
                ...options,
                sort,
                skip,
                limit
            }
        );

        const countItems = () => this.count(
            filter,
            { session }
        );

        let items;
        let total;

        if (session) {
            items = await findItems();
            total = await countItems();
        } else {
            [items, total] = await Promise.all([
                findItems(),
                countItems()
            ]);
        }

        const totalPages = Math.ceil(total / limit);

        return {
            items,

            pagination: {
                page,
                limit,
                total,
                totalPages,

                hasNextPage: page < totalPages,

                hasPreviousPage: page > 1
            }
        };
    }

    async aggregate(pipeline, options = {}) {
        const query = this.model.aggregate(
            pipeline
        );

        if (options.session) {
            query.session(options.session);
        }

        return query.exec();
    }

    assertFilter(filter) {
        if (
            !filter ||
            typeof filter !== 'object' ||
            Array.isArray(filter) ||
            Object.keys(filter).length === 0
        ) {
            throw new Error(
                'A non-empty query filter is required'
            );
        }
    }
}

module.exports = BaseRepository;