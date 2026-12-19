'use strict';

const { mapError } = require('./errorMapper');

const response = require('../utils/response');

const {
    ERROR_CODES,
    HTTP_STATUS,
    getErrorMessage
} = require('../constants');

function errorHandler(error, request, reply) {
    const mappedError = mapError(error);

    const statusCode = mappedError.statusCode;

    const logData = {
        requestId: request.id,
        method: request.method,
        route: request.routeOptions?.url,
        statusCode,
        errorCode: mappedError.code,
        errorName: error?.name,
        mongoErrorCode: error.code,

        mongoErrorCodeName: error.codeName,

        originalMessage: error.message,

        originalStack: error.stack,

        errorLabels: error.errorLabels
    };

    // Server error
    if (statusCode >= 500) {
        request.log.error(
            logData,
            'Request processing failed'
        );
    } else if (
        statusCode === 403 ||
        statusCode === 429
    ) {
        request.log.warn(
            logData,
            'Request rejected'
        );
    } else {
        request.log.debug(
            logData,
            'Client request error'
        );
    }

    if (reply.sent) {
        return;
    }

    // Không trả lỗi nội bộ ra Frontend
    const message = statusCode >= 500
        ? getErrorMessage(mappedError.code)
        : mappedError.message;

    const details = statusCode < 500
        ? mappedError.details
        : null;

    return response.error(
        reply,
        mappedError.code,
        statusCode,
        message,
        details
    );
}

function notFoundHandler(request, reply) {
    return response.error(
        reply,
        ERROR_CODES.NOT_FOUND,
        HTTP_STATUS.NOT_FOUND,
        'API không tồn tại'
    );
}

function registerErrorHandlers(app) {
    app.setErrorHandler(errorHandler);

    app.setNotFoundHandler(notFoundHandler);
}

module.exports = {
    errorHandler,
    notFoundHandler,
    registerErrorHandlers
};