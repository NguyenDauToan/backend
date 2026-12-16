'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const {
    randomUUID
} = require('node:crypto');

const MIME_EXTENSIONS = Object.freeze({
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp'
});

function generateFileName(mimeType) {
    if (!Object.hasOwn(MIME_EXTENSIONS, mimeType)) {
        throw new Error('Unsupported file type');
    }

    return `${randomUUID()}${MIME_EXTENSIONS[mimeType]}`;
}

function isAllowedMimeType(mimeType) {
    return Object.hasOwn(
        MIME_EXTENSIONS,
        mimeType
    );
}

function getFileExtension(fileName) {
    if (typeof fileName !== 'string') {
        throw new TypeError('Invalid file name');
    }

    return path.extname(fileName)
        .toLowerCase();
}

function isValidFileSize(
    size,
    maxSize = 5 * 1024 * 1024
) {
    return (
        Number.isSafeInteger(size) &&
        Number.isSafeInteger(maxSize) &&
        size > 0 &&
        maxSize > 0 &&
        size <= maxSize
    );
}

function formatFileSize(bytes) {
    if (
        !Number.isFinite(bytes) ||
        bytes < 0
    ) {
        throw new RangeError('Invalid file size');
    }

    if (bytes === 0) {
        return '0 B';
    }

    const units = [
        'B',
        'KB',
        'MB',
        'GB',
        'TB'
    ];

    const index = Math.min(
        Math.max(
            0,
            Math.floor(
                Math.log(bytes) / Math.log(1024)
            )
        ),
        units.length - 1
    );

    const value = bytes / 1024 ** index;

    return `${value.toFixed(2)} ${units[index]}`;
}

function safeResolvePath(root, ...segments) {
    const rootPath = path.resolve(root);

    const target = path.resolve(
        rootPath,
        ...segments
    );

    const relative = path.relative(
        rootPath,
        target
    );

    if (
        relative === '..' ||
        relative.startsWith(`..${path.sep}`) ||
        path.isAbsolute(relative)
    ) {
        throw new Error('Invalid file path');
    }

    return target;
}

async function ensureDirectory(directory) {
    await fs.mkdir(directory, {
        recursive: true
    });

    return directory;
}

async function fileExists(filePath) {
    try {
        const stats = await fs.stat(filePath);

        return stats.isFile();
    } catch (error) {
        if (error.code === 'ENOENT') {
            return false;
        }

        throw error;
    }
}

async function deleteFile(root, ...segments) {
    const filePath = safeResolvePath(
        root,
        ...segments
    );

    try {
        await fs.unlink(filePath);

        return true;
    } catch (error) {
        if (error.code === 'ENOENT') {
            return false;
        }

        throw error;
    }
}

module.exports = {
    MIME_EXTENSIONS,
    generateFileName,
    isAllowedMimeType,
    getFileExtension,
    isValidFileSize,
    formatFileSize,
    safeResolvePath,
    ensureDirectory,
    fileExists,
    deleteFile
};