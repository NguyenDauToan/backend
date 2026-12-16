'use strict';

function asyncHandler(handler) {
    if (typeof handler !== 'function') {
        throw new TypeError(
            'Handler must be a function'
        );
    }

    return async function wrappedHandler(
        request,
        reply
    ) {
        return handler.call(
            this,
            request,
            reply
        );
    };
}

module.exports = {
    asyncHandler
};