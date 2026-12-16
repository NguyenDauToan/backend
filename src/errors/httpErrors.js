'use strict';

const AppError = require('./AppError');

const {
    HTTP_STATUS,
    ERROR_CODES
} = require('../constants');

class BadRequestError extends AppError {
    constructor(
        message = null,
        code = ERROR_CODES.BAD_REQUEST,
        details = null
    ) {
        super({
            code,
            message,
            details,
            statusCode: HTTP_STATUS.BAD_REQUEST
        });
    }
}

class UnauthorizedError extends AppError {
    constructor(
        message = null,
        code = ERROR_CODES.UNAUTHORIZED
    ) {
        super({
            code,
            message,
            statusCode: HTTP_STATUS.UNAUTHORIZED
        });
    }
}

class ForbiddenError extends AppError {
    constructor(
        message = null,
        code = ERROR_CODES.FORBIDDEN
    ) {
        super({
            code,
            message,
            statusCode: HTTP_STATUS.FORBIDDEN
        });
    }
}

class NotFoundError extends AppError {
    constructor(
        message = null,
        code = ERROR_CODES.NOT_FOUND
    ) {
        super({
            code,
            message,
            statusCode: HTTP_STATUS.NOT_FOUND
        });
    }
}

class ConflictError extends AppError {
    constructor(
        message = null,
        code = ERROR_CODES.CONFLICT
    ) {
        super({
            code,
            message,
            statusCode: HTTP_STATUS.CONFLICT
        });
    }
}

class ValidationError extends AppError {
    constructor(
        message = null,
        details = null
    ) {
        super({
            code: ERROR_CODES.VALIDATION_ERROR,
            message,
            details,
            statusCode: HTTP_STATUS.BAD_REQUEST
        });
    }
}

class RateLimitError extends AppError {
    constructor(message = null) {
        super({
            code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
            message,
            statusCode: HTTP_STATUS.TOO_MANY_REQUESTS
        });
    }
}

class ServiceUnavailableError extends AppError {
    constructor(
        message = null,
        code = ERROR_CODES.SERVICE_UNAVAILABLE
    ) {
        super({
            code,
            message,
            statusCode: HTTP_STATUS.SERVICE_UNAVAILABLE
        });
    }
}

class DatabaseError extends AppError {
    constructor(cause) {
        super({
            code: ERROR_CODES.DATABASE_ERROR,
            statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
            cause
        });
    }
}

class ExternalServiceError extends AppError {
    constructor(
        code = ERROR_CODES.SERVICE_UNAVAILABLE,
        cause
    ) {
        super({
            code,
            statusCode: HTTP_STATUS.BAD_GATEWAY,
            cause
        });
    }
}

module.exports = {
    BadRequestError,
    UnauthorizedError,
    ForbiddenError,
    NotFoundError,
    ConflictError,
    ValidationError,
    RateLimitError,
    ServiceUnavailableError,
    DatabaseError,
    ExternalServiceError
};