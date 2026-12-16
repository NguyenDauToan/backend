'use strict';

const {
    ERROR_CODES,
    HTTP_STATUS,
    getErrorMessage
} = require('../constants');

class AppError extends Error {
    constructor({
        code = ERROR_CODES.INTERNAL_SERVER_ERROR,
        statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR,
        message = null,
        details = null,
        cause = undefined
    } = {}) {
        super(
            message || getErrorMessage(code),
            { cause }
        );

        this.name = this.constructor.name;

        this.code = code;

        this.statusCode =
            Number.isInteger(statusCode) &&
            statusCode >= 400 &&
            statusCode <= 599
                ? statusCode
                : HTTP_STATUS.INTERNAL_SERVER_ERROR;

        this.details = details;

        this.isOperational = true;

        Error.captureStackTrace(
            this,
            this.constructor
        );
    }
}

module.exports = AppError;