'use strict';

const {
    HTTP_STATUS,
    ERROR_CODES,
    SUCCESS_MESSAGES,
    getErrorMessage
} = require('../constants');

function success(
    reply,
    data = null,
    message = SUCCESS_MESSAGES.SUCCESS,
    statusCode = HTTP_STATUS.OK,
    meta = null
) {
    const response = {
        success: true,
        message,
        data
    };

    if (meta !== null) {
        response.meta = meta;
    }

    return reply.code(statusCode).send(response);
}

function created(
    reply,
    data = null,
    message = SUCCESS_MESSAGES.CREATED
) {
    return success(
        reply,
        data,
        message,
        HTTP_STATUS.CREATED
    );
}

function error(
    reply,
    code = ERROR_CODES.INTERNAL_SERVER_ERROR,
    statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR,
    message = null,
    details = null
) {
    const response = {
        success: false,
        error: {
            code,
            message: message || getErrorMessage(code)
        }
    };

    if (details !== null && statusCode < 500) {
        response.error.details = details;
    }

    if (reply.request?.id) {
        response.requestId = reply.request.id;
    }

    return reply.code(statusCode).send(response);
}

function paginated(
    reply,
    items,
    pagination,
    message = SUCCESS_MESSAGES.SUCCESS
) {
    return success(
        reply,
        items,
        message,
        HTTP_STATUS.OK,
        { pagination }
    );
}

function noContent(reply) {
    return reply.code(HTTP_STATUS.NO_CONTENT).send();
}

module.exports = {
    success,
    created,
    error,
    paginated,
    noContent
};