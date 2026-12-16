'use strict';

const {
    setTimeout: sleep
} = require('node:timers/promises');

async function retry(operation, options = {}) {
    const {
        maxRetries = 2,
        initialDelay = 200,
        maxDelay = 5000,
        factor = 2,
        jitter = true,
        shouldRetry = () => false,
        onRetry = null,
        signal
    } = options;

    if (
        typeof operation !== 'function' ||
        !Number.isInteger(maxRetries) ||
        maxRetries < 0 ||
        maxRetries > 10 ||
        !Number.isFinite(initialDelay) ||
        initialDelay < 0 ||
        !Number.isFinite(maxDelay) ||
        maxDelay < initialDelay ||
        !Number.isFinite(factor) ||
        factor < 1
    ) {
        throw new Error('Invalid retry configuration');
    }

    for (
        let attempt = 0;
        attempt <= maxRetries;
        attempt++
    ) {
        signal?.throwIfAborted();

        try {
            return await operation({
                attempt,
                signal
            });
        } catch (error) {
            signal?.throwIfAborted();

            const canRetry =
                attempt < maxRetries &&
                await shouldRetry(error, attempt);

            if (!canRetry) {
                throw error;
            }

            let delay = Math.min(
                initialDelay * factor ** attempt,
                maxDelay
            );

            if (jitter) {
                delay *= 0.5 + Math.random() * 0.5;
            }

            delay = Math.round(delay);

            if (onRetry) {
                await onRetry({
                    error,
                    attempt: attempt + 1,
                    delay
                });
            }

            await sleep(
                delay,
                undefined,
                { signal }
            );
        }
    }
}

function isTransientError(error) {
    const codes = [
        'ECONNRESET',
        'ETIMEDOUT',
        'EAI_AGAIN',
        'ECONNREFUSED',
        'UND_ERR_CONNECT_TIMEOUT'
    ];

    const status =
        error?.statusCode ??
        error?.response?.status;

    return (
        codes.includes(error?.code) ||
        codes.includes(error?.cause?.code) ||
        [502, 503, 504].includes(status)
    );
}

module.exports = {
    retry,
    isTransientError
};