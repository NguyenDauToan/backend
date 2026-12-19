
'use strict';

const {
    hasPermission
} = require('../constants');

const {
    extractSocketToken,
    verifySocketIdentity
} = require('./auth');

function createEventError(code, message) {
    const error = new Error(message);

    error.code = code;
    error.statusCode = 400;

    return error;
}

function checkRateLimit(
    socket,
    event,
    max,
    windowMs
) {
    if (!socket.data.eventLimits) {
        socket.data.eventLimits = new Map();
    }

    const now = Date.now();

    let bucket = socket.data.eventLimits.get(event);

    if (!bucket || now >= bucket.resetAt) {

        bucket = {
            count: 0,
            resetAt: now + windowMs
        };

        socket.data.eventLimits.set(
            event,
            bucket
        );
    }

    if (bucket.count >= max) {
        throw createEventError(
            'RATE_LIMIT_EXCEEDED',
            'Bạn đang gửi yêu cầu quá nhanh'
        );
    }

    bucket.count += 1;
}

function registerEvent(
    app,
    socket,
    event,
    options,
    handler
) {
    if (
        typeof event !== 'string' ||
        !event
    ) {
        throw new Error(
            'Invalid socket event name'
        );
    }

    socket.on(event, async (payload, ack) => {

        if (typeof payload === 'function') {
            ack = payload;
            payload = {};
        }

        const respond = typeof ack === 'function'
            ? ack
            : result => {
                if (!result.success) {
                    socket.emit(
                        'socket:error',
                        result.error
                    );
                }
            };

        try {

            checkRateLimit(
                socket,
                event,
                options.max || 30,
                options.windowMs || 60000
            );

            // Revalidate account and session.
            const actor = await verifySocketIdentity(
                app,
                extractSocketToken(socket)
            );

            socket.data.user = actor;

            if (
                options.permission &&
                !hasPermission(
                    actor.role,
                    options.permission
                )
            ) {
                throw createEventError(
                    'FORBIDDEN',
                    'Bạn không có quyền thực hiện thao tác này'
                );
            }

            if (
                options.roles &&
                !options.roles.includes(actor.role)
            ) {
                throw createEventError(
                    'FORBIDDEN',
                    'Vai trò không được phép'
                );
            }

            let data = payload ?? {};

            if (options.schema) {

                const result =
                    await options.schema.safeParseAsync(data);

                if (!result.success) {

                    return respond({
                        success: false,

                        error: {
                            code: 'VALIDATION_ERROR',

                            message:
                                'Dữ liệu không hợp lệ',

                            details:
                                result.error.flatten()
                        }
                    });
                }

                data = result.data;
            }

            if (!socket.connected) {
                return;
            }

            const result = await handler(
                data,
                actor
            );

            respond({
                success: true,
                data: result ?? null
            });

        } catch (error) {

            const authError =
                error.data?.code === 'UNAUTHORIZED';

            const clientError =
                error.statusCode >= 400 &&
                error.statusCode < 500;

            if (!clientError && !authError) {

                app.log.error({
                    err: error,
                    event,
                    socketId: socket.id
                }, 'Socket event failed');
            }

            respond({
                success: false,

                error: {
                    code: authError
                        ? 'UNAUTHORIZED'
                        : clientError
                            ? error.code || 'BAD_REQUEST'
                            : 'INTERNAL_SERVER_ERROR',

                    message: authError
                        ? 'Phiên đăng nhập không hợp lệ'
                        : clientError
                            ? error.message
                            : 'Đã xảy ra lỗi hệ thống'
                }
            });

            if (authError) {
                socket.disconnect();
            }
        }
    });
}

module.exports = {
    registerEvent,
    checkRateLimit,
    createEventError
};
