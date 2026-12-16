'use strict';

const AppError = require('./AppError');

const {
    BadRequestError,
    UnauthorizedError,
    ForbiddenError,
    ConflictError,
    ValidationError,
    RateLimitError,
    ServiceUnavailableError,
    DatabaseError
} = require('./httpErrors');

const {
    ERROR_CODES,
    HTTP_STATUS
} = require('../constants');

function mapDuplicateKeyError(error) {
    const fields = Object.keys(
        error.keyPattern || error.keyValue || {}
    );

    if (fields.includes('email')) {
        return new ConflictError(
            'Email đã được sử dụng',
            ERROR_CODES.EMAIL_ALREADY_EXISTS
        );
    }

    if (fields.includes('phone')) {
        return new ConflictError(
            'Số điện thoại đã được sử dụng',
            ERROR_CODES.PHONE_ALREADY_EXISTS
        );
    }

    if (fields.includes('sku')) {
        return new ConflictError(
            'Mã SKU đã tồn tại',
            ERROR_CODES.SKU_ALREADY_EXISTS
        );
    }

    return new ConflictError(
        'Dữ liệu đã tồn tại'
    );
}

function mapMongooseValidationError(error) {
    const details = Object.values(
        error.errors || {}
    ).map(item => ({
        field: item.path,
        message: 'Giá trị không hợp lệ'
    }));

    return new ValidationError(
        'Dữ liệu không hợp lệ',
        details
    );
}

function mapZodError(error) {
    const details = (error.issues || []).map(
        issue => ({
            field: issue.path.join('.'),
            message: 'Giá trị không hợp lệ',
            code: issue.code
        })
    );

    return new ValidationError(
        'Dữ liệu đầu vào không hợp lệ',
        details
    );
}

function mapError(error) {
    // Lỗi do Backend chủ động tạo
    if (error instanceof AppError) {
        return error;
    }

    // MongoDB duplicate key
    if (error?.code === 11000) {
        return mapDuplicateKeyError(error);
    }

    // Zod
    if (error?.name === 'ZodError') {
        return mapZodError(error);
    }

    // Mongoose Validation
    if (error?.name === 'ValidationError') {
        return mapMongooseValidationError(error);
    }

    // MongoDB ObjectId
    if (error?.name === 'CastError') {
        return new BadRequestError(
            'Định dạng dữ liệu không hợp lệ',
            error.kind === 'ObjectId'
                ? ERROR_CODES.INVALID_OBJECT_ID
                : ERROR_CODES.BAD_REQUEST
        );
    }

    // Optimistic concurrency
    if (error?.name === 'VersionError') {
        return new ConflictError(
            'Dữ liệu vừa được cập nhật. Vui lòng thử lại'
        );
    }

    // MongoDB connection
    if (
        [
            'MongoServerSelectionError',
            'MongooseServerSelectionError',
            'MongoNetworkError',
            'MongoNetworkTimeoutError',
            'MongoNotConnectedError'
        ].includes(error?.name)
    ) {
        return new ServiceUnavailableError(
            'Database tạm thời không khả dụng',
            ERROR_CODES.DATABASE_ERROR
        );
    }

    // Fastify JWT expired
    if (
        error?.code ===
            'FST_JWT_AUTHORIZATION_TOKEN_EXPIRED' ||
        error?.code === 'FAST_JWT_EXPIRED' ||
        error?.name === 'TokenExpiredError'
    ) {
        return new UnauthorizedError(
            'Phiên đăng nhập đã hết hạn',
            ERROR_CODES.TOKEN_EXPIRED
        );
    }

    // Fastify JWT missing
    if (
        error?.code ===
        'FST_JWT_NO_AUTHORIZATION_IN_HEADER'
    ) {
        return new UnauthorizedError(
            'Vui lòng đăng nhập',
            ERROR_CODES.TOKEN_MISSING
        );
    }

    // Invalid JWT
    if (
        String(error?.code || '')
            .startsWith('FST_JWT_') ||
        String(error?.code || '')
            .startsWith('FAST_JWT_') ||
        error?.name === 'JsonWebTokenError'
    ) {
        return new UnauthorizedError(
            'Token không hợp lệ',
            ERROR_CODES.TOKEN_INVALID
        );
    }

    // Fastify schema validation
    if (Array.isArray(error?.validation)) {
        const details = error.validation.map(
            item => ({
                field: item.instancePath || '',
                message: 'Giá trị không hợp lệ'
            })
        );

        return new ValidationError(
            'Dữ liệu đầu vào không hợp lệ',
            details
        );
    }

    // Upload
    if (
        [
            'FST_REQ_FILE_TOO_LARGE',
            'FST_ERR_CTP_BODY_TOO_LARGE'
        ].includes(error?.code)
    ) {
        return new AppError({
            code: ERROR_CODES.FILE_TOO_LARGE,
            statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE
        });
    }

    if (
        [
            'FST_FILES_LIMIT',
            'FST_PARTS_LIMIT',
            'FST_FIELDS_LIMIT'
        ].includes(error?.code)
    ) {
        return new AppError({
            code: ERROR_CODES.FILE_LIMIT_EXCEEDED,
            statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE,
            message: 'Vượt quá giới hạn upload'
        });
    }

    // Rate limit
    if (error?.statusCode === 429) {
        return new RateLimitError();
    }

    // External service timeout
    if (error?.code === 'ETIMEDOUT') {
        return new AppError({
            code: ERROR_CODES.REQUEST_TIMEOUT,
            statusCode: HTTP_STATUS.GATEWAY_TIMEOUT,
            message: 'Dịch vụ phản hồi quá thời gian chờ',
            cause: error
        });
    }

    // Other MongoDB errors
    if (error?.name === 'MongoServerError') {
        return new DatabaseError(error);
    }

    // HTTP errors
    switch (error?.statusCode) {
        case 400:
            return new BadRequestError();

        case 401:
            return new UnauthorizedError();

        case 403:
            return new ForbiddenError();

        case 404:
            return new AppError({
                code: ERROR_CODES.NOT_FOUND,
                statusCode: HTTP_STATUS.NOT_FOUND
            });

        case 409:
            return new ConflictError();

        case 413:
            return new AppError({
                code: ERROR_CODES.BAD_REQUEST,
                statusCode: 413,
                message: 'Dữ liệu vượt quá giới hạn'
            });

        case 415:
            return new AppError({
                code: ERROR_CODES.BAD_REQUEST,
                statusCode: 415,
                message: 'Định dạng dữ liệu không được hỗ trợ'
            });

        case 503:
            return new ServiceUnavailableError();
    }

    // Unknown error
    const internalError = new AppError({
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
        cause: error
    });

    internalError.isOperational = false;

    return internalError;
}

module.exports = {
    mapError,
    mapDuplicateKeyError,
    mapMongooseValidationError,
    mapZodError
};