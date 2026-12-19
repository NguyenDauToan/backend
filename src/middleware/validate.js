
'use strict';

const {
    ValidationError
} = require('../errors');

const {
    sanitizeMongoInput
} = require('../utils/sanitize');

const ALLOWED_SOURCES = Object.freeze([
    'body',
    'query',
    'params'
]);

/**
 * Normalize framework-generated query objects.
 */
function normalizeValidationInput(value, source) {
    if (value == null) {
        return {};
    }

    if (
        (source === 'query' || source === 'params') &&
        typeof value === 'object' &&
        !Array.isArray(value)
    ) {
        return Object.fromEntries(
            Object.entries(value)
        );
    }

    return value;
}

function validate(schemas = {}) {
    for (const [source, schema] of Object.entries(schemas)) {
        if (
            !ALLOWED_SOURCES.includes(source) ||
            typeof schema?.safeParseAsync !== 'function'
        ) {
            throw new Error(
                `Invalid validation schema: ${source}`
            );
        }
    }

    return async function (request, reply) {
        const errors = [];
        const validated = {};

        for (const source of ALLOWED_SOURCES) {
            const schema = schemas[source];

            if (!schema) {
                continue;
            }

            let input;

            try {
                const normalizedInput =
                    normalizeValidationInput(
                        request[source],
                        source
                    );

                input = sanitizeMongoInput(
                    normalizedInput
                );

            } catch (error) {
                request.log?.warn({
                    source,
                    errorName: error.name
                }, 'Input sanitization failed');

                errors.push({
                    source,
                    field: '',
                    message: 'Dữ liệu đầu vào không hợp lệ'
                });

                continue;
            }

            const result = await schema.safeParseAsync(
                input
            );

            if (!result.success) {
                for (const issue of result.error.issues) {
                    errors.push({
                        source,
                        field: issue.path.join('.'),
                        message: issue.message,
                        code: issue.code
                    });
                }

                continue;
            }

            validated[source] = result.data;
        }

        if (errors.length > 0) {
            throw new ValidationError(
                'Dữ liệu đầu vào không hợp lệ',
                errors
            );
        }

        for (const [source, data] of Object.entries(validated)) {
            request[source] = data;
        }
    };
}

function validateBody(schema) {
    return validate({
        body: schema
    });
}

function validateQuery(schema) {
    return validate({
        query: schema
    });
}

function validateParams(schema) {
    return validate({
        params: schema
    });
}

module.exports = {
    validate,
    validateBody,
    validateQuery,
    validateParams
};
