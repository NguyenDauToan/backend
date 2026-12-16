const path = require('node:path');
const env = require('./env');

const uploadConfig = {
    rootDirectory: path.resolve(
        __dirname,
        '../../',
        env.UPLOAD_DIR
    ),

    limits: {
        fileSize: env.UPLOAD_MAX_FILE_SIZE,

        files: env.UPLOAD_MAX_FILES,

        fields: 20,

        fieldSize: 65536,

        parts: 25
    },

    directories: {
        avatars: 'avatars',

        products: 'products',

        categories: 'categories',

        reviews: 'reviews',

        chat: 'chat',

        delivery: 'delivery',

        temp: 'temp'
    },

    allowedMimeTypes: [
        'image/jpeg',
        'image/png',
        'image/webp'
    ],

    allowedExtensions: [
        '.jpg',
        '.jpeg',
        '.png',
        '.webp'
    ],

    image: {
        quality: 80,

        maxWidth: 1920,

        maxHeight: 1920,

        thumbnailWidth: 400,

        thumbnailHeight: 400,

        outputFormat: 'webp'
    }
};

module.exports = uploadConfig;
