'use strict';

class TimeoutError extends Error {
    constructor(message = 'Operation timed out') {
        super(message);

        this.name = 'TimeoutError';
        this.code = 'ETIMEDOUT';
    }
}

function validateTimeout(milliseconds) {
    if (
        !Number.isInteger(milliseconds) ||
        milliseconds < 1 ||
        milliseconds > 2147483647
    ) {
        throw new RangeError('Invalid timeout');
    }
}

async function withTimeout(
    operation,
    milliseconds = 5000,
    externalSignal
) {
    validateTimeout(milliseconds);

    if (typeof operation !== 'function') {
        throw new TypeError('Invalid operation');
    }

    const controller = new AbortController();

    const signal = externalSignal
        ? AbortSignal.any([
            controller.signal,
            externalSignal
        ])
        : controller.signal;

    signal.throwIfAborted();

    let timer;
    let onAbort;

    const abortPromise = new Promise(
        (_, reject) => {
            onAbort = () => {
                reject(signal.reason);
            };

            signal.addEventListener(
                'abort',
                onAbort,
                { once: true }
            );

            timer = setTimeout(() => {
                controller.abort(
                    new TimeoutError()
                );
            }, milliseconds);
        }
    );

    try {
        return await Promise.race([
            Promise.resolve().then(() => {
                signal.throwIfAborted();

                return operation(signal);
            }),
            abortPromise
        ]);
    } finally {
        clearTimeout(timer);

        signal.removeEventListener(
            'abort',
            onAbort
        );
    }
}

async function fetchWithTimeout(
    url,
    options = {},
    milliseconds = 5000
) {
    return withTimeout(
        signal => fetch(url, {
            ...options,
            signal
        }),
        milliseconds,
        options.signal
    );
}

module.exports = {
    TimeoutError,
    withTimeout,
    fetchWithTimeout
};