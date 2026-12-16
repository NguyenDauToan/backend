'use strict';

const multipart = require('@fastify/multipart');
const sharp = require('sharp');

const {
    randomUUID
} = require('node:crypto');

const fs = require('node:fs/promises');

const uploadConfig = require('../config/upload');

const {
    AppError,
    BadRequestError
} = require('../errors');

const {
    ERROR_CODES,
    HTTP_STATUS
} = require('../constants');

const {
    safeResolvePath,
    ensureDirectory
} = require('../utils/file');

const ALLOWED_IMAGE_FORMATS = Object.freeze([
    'jpeg',
    'png',
    'webp'
]);

const MAX_IMAGE_PIXELS = 16000000;

const MAX_IMAGE_WIDTH = 1920;

const MAX_IMAGE_HEIGHT = 1920;

const IMAGE_QUALITY = 80;

const ALLOWED_DIRECTORIES = Object.freeze([
    'avatars',
    'products',
    'categories',
    'reviews',
    'chat',
    'delivery'
]);

async function registerUpload(app) {
    await ensureDirectory(
        uploadConfig.rootDirectory
    );

    for (const directory of ALLOWED_DIRECTORIES) {
        await ensureDirectory(
            safeResolvePath(
                uploadConfig.rootDirectory,
                directory
            )
        );
    }

    await app.register(multipart, {
        limits: uploadConfig.limits,

        throwFileSizeLimit: true
    });
}

function validateUploadDirectory(directory) {
    if (!ALLOWED_DIRECTORIES.includes(directory)) {
        throw new BadRequestError(
            'Thư mục upload không hợp lệ'
        );
    }
}

function invalidImageError() {
    return new BadRequestError(
        'File ảnh không hợp lệ hoặc không được hỗ trợ',
        ERROR_CODES.INVALID_FILE_TYPE
    );
}

async function processImage(buffer) {
    if (
        !Buffer.isBuffer(buffer) ||
        buffer.length === 0
    ) {
        throw invalidImageError();
    }

    if (buffer.length > uploadConfig.limits.fileSize) {
        throw new AppError({
            code: ERROR_CODES.FILE_TOO_LARGE,

            statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE
        });
    }

    try {
        const image = sharp(buffer, {
            limitInputPixels: MAX_IMAGE_PIXELS,

            failOn: 'error'
        });

        const metadata = await image.metadata();

        if (
            !ALLOWED_IMAGE_FORMATS.includes(metadata.format) ||
            !metadata.width ||
            !metadata.height ||
            metadata.width * metadata.height > MAX_IMAGE_PIXELS ||
            (metadata.pages || 1) > 1
        ) {
            throw invalidImageError();
        }

        const output = await image
            .rotate()
            .resize({
                width: MAX_IMAGE_WIDTH,

                height: MAX_IMAGE_HEIGHT,

                fit: 'inside',

                withoutEnlargement: true
            })
            .webp({
                quality: IMAGE_QUALITY
            })
            .toBuffer({
                resolveWithObject: true
            });

        return {
            buffer: output.data,

            width: output.info.width,

            height: output.info.height,

            size: output.info.size,

            mimeType: 'image/webp'
        };

    } catch (error) {
        if (error instanceof AppError) {
            throw error;
        }

        throw invalidImageError();
    }
}

async function saveImage(buffer, directory) {
    validateUploadDirectory(directory);

    const image = await processImage(buffer);

    const fileName = `${randomUUID()}.webp`;

    const targetDirectory = safeResolvePath(
        uploadConfig.rootDirectory,
        directory
    );

    const filePath = safeResolvePath(
        targetDirectory,
        fileName
    );

    await ensureDirectory(targetDirectory);

    await fs.writeFile(
        filePath,
        image.buffer,
        {
            flag: 'wx'
        }
    );

    return {
        fileName,

        relativePath: `${directory}/${fileName}`,

        url: `/uploads/${directory}/${fileName}`,

        mimeType: image.mimeType,

        size: image.size,

        width: image.width,

        height: image.height
    };
}

async function uploadSingleImage(
    request,
    directory = 'products'
) {
    validateUploadDirectory(directory);

    if (!request.isMultipart()) {
        throw new BadRequestError(
            'Yêu cầu phải có định dạng multipart/form-data'
        );
    }

    let uploadedBuffer = null;

    for await (const part of request.parts({
        limits: {
            ...uploadConfig.limits,

            files: 1
        }
    })) {
        if (part.type !== 'file') {
            continue;
        }

        const buffer = await part.toBuffer();

        if (
            !uploadConfig.allowedMimeTypes.includes(
                part.mimetype
            )
        ) {
            throw invalidImageError();
        }

        if (part.file.truncated) {
            throw new AppError({
                code: ERROR_CODES.FILE_TOO_LARGE,

                statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE
            });
        }

        uploadedBuffer = buffer;
    }

    if (!uploadedBuffer) {
        throw new BadRequestError(
            'Vui lòng chọn hình ảnh'
        );
    }

    return saveImage(
        uploadedBuffer,
        directory
    );
}

async function uploadMultipleImages(
    request,
    directory = 'products'
) {
    validateUploadDirectory(directory);

    if (!request.isMultipart()) {
        throw new BadRequestError(
            'Yêu cầu phải có định dạng multipart/form-data'
        );
    }

    const images = [];

    try {
        for await (const part of request.parts()) {
            if (part.type !== 'file') {
                continue;
            }

            const buffer = await part.toBuffer();

            if (
                !uploadConfig.allowedMimeTypes.includes(
                    part.mimetype
                )
            ) {
                throw invalidImageError();
            }

            if (part.file.truncated) {
                throw new AppError({
                    code: ERROR_CODES.FILE_TOO_LARGE,

                    statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE
                });
            }

            const image = await saveImage(
                buffer,
                directory
            );

            images.push(image);
        }

        if (images.length === 0) {
            throw new BadRequestError(
                'Vui lòng chọn hình ảnh'
            );
        }

        return images;

    } catch (error) {
        // Xóa ảnh đã lưu nếu upload thất bại
        await Promise.allSettled(
            images.map(image => {
                const filePath = safeResolvePath(
                    uploadConfig.rootDirectory,
                    image.relativePath
                );

                return fs.unlink(filePath);
            })
        );

        throw error;
    }
}

module.exports = {
    registerUpload,
    processImage,
    saveImage,
    uploadSingleImage,
    uploadMultipleImages
};