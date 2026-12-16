const path = require('node:path');
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({
    path: path.resolve(__dirname, '../../.env')
});

const booleanEnv = z
    .enum(['true', 'false'])
    .transform(value => value === 'true');

const envSchema = z.object({
    // Application
    NODE_ENV: z.enum([
        'development',
        'production',
        'test'
    ]).default('development'),

    APP_NAME: z.string().default('Sales Backend'),
    APP_VERSION: z.string().default('1.0.0'),

    HOST: z.string().default('0.0.0.0'),

    PORT: z.coerce.number()
        .int()
        .min(1)
        .max(65535)
        .default(3000),

    API_PREFIX: z.string().default('/api/v1'),

    TRUST_PROXY: booleanEnv.default('false'),

    REQUEST_TIMEOUT: z.coerce.number()
        .int().positive().default(30000),

    BODY_LIMIT: z.coerce.number()
        .int().positive().default(1048576),

    // MongoDB
    MONGODB_URI: z.string().regex(
        /^mongodb(\+srv)?:\/\//
    ),

    MONGODB_MAX_POOL_SIZE: z.coerce.number()
        .int().positive().default(50),

    MONGODB_MIN_POOL_SIZE: z.coerce.number()
        .int().nonnegative().default(5),

    MONGODB_CONNECT_TIMEOUT: z.coerce.number()
        .int().positive().default(10000),

    MONGODB_SERVER_SELECTION_TIMEOUT: z.coerce.number()
        .int().positive().default(5000),

    MONGODB_SOCKET_TIMEOUT: z.coerce.number()
        .int().positive().default(45000),

    // Redis
    REDIS_URL: z.string()
        .regex(/^rediss?:\/\//),

    REDIS_KEY_PREFIX: z.string().default('sales:'),

    REDIS_CACHE_TTL: z.coerce.number()
        .int().positive().default(300),

    // JWT
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),

    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

    JWT_ISSUER: z.string().default('sales-backend'),
    JWT_AUDIENCE: z.string().default('sales-app'),

    // CORS
    CORS_ORIGINS: z.string()
        .default('http://localhost:5173'),

    // Rate limit
    RATE_LIMIT_MAX: z.coerce.number()
        .int().positive().default(120),

    RATE_LIMIT_WINDOW_MS: z.coerce.number()
        .int().positive().default(60000),

    AUTH_RATE_LIMIT_MAX: z.coerce.number()
        .int().positive().default(10),

    // Logger
    LOG_LEVEL: z.enum([
        'fatal',
        'error',
        'warn',
        'info',
        'debug',
        'trace',
        'silent'
    ]).default('info'),
    GOOGLE_AUTH_ENABLED: booleanEnv.default('false'),

    GOOGLE_AUTH_CLIENT_ID: z.string()
        .trim()
        .default(''),
    // Google Maps
    GOOGLE_MAPS_ENABLED: booleanEnv.default('false'),
    GOOGLE_MAPS_API_KEY: z.string().default(''),

    GOOGLE_MAPS_TIMEOUT: z.coerce.number()
        .int().positive().default(5000),

    // Firebase
    FIREBASE_ENABLED: booleanEnv.default('false'),
    FIREBASE_PROJECT_ID: z.string().default(''),
    FIREBASE_CLIENT_EMAIL: z.string().default(''),
    FIREBASE_PRIVATE_KEY: z.string().default(''),

    // Rust
    RUST_ENABLED: booleanEnv.default('false'),

    RUST_SERVICE_URL: z.string().url()
        .default('http://127.0.0.1:8080'),

    RUST_SERVICE_TOKEN: z.string().default(''),

    RUST_TIMEOUT: z.coerce.number()
        .int().positive().default(3000),

    // Queue
    QUEUE_PREFIX: z.string().default('sales-queue'),

    QUEUE_ATTEMPTS: z.coerce.number()
        .int().positive().default(3),

    QUEUE_BACKOFF_MS: z.coerce.number()
        .int().positive().default(2000),

    WORKER_CONCURRENCY: z.coerce.number()
        .int().positive().default(5),

    // Socket.IO
    SOCKET_PATH: z.string().default('/socket.io'),

    SOCKET_PING_INTERVAL: z.coerce.number()
        .int().positive().default(25000),

    SOCKET_PING_TIMEOUT: z.coerce.number()
        .int().positive().default(20000),

    // Upload
    UPLOAD_DIR: z.string().default('uploads'),

    UPLOAD_MAX_FILE_SIZE: z.coerce.number()
        .int().positive().default(5242880),

    UPLOAD_MAX_FILES: z.coerce.number()
        .int().positive().default(5)
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
    const errors = result.error.issues
        .map(issue => {
            return `${issue.path.join('.')}: ${issue.message}`;
        })
        .join('\n');

    throw new Error(
        `Invalid environment configuration:\n${errors}`
    );
}

const env = result.data;

if (
    env.MONGODB_MIN_POOL_SIZE >
    env.MONGODB_MAX_POOL_SIZE
) {
    throw new Error(
        'MongoDB minPoolSize cannot exceed maxPoolSize'
    );
}

if (
    env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET
) {
    throw new Error(
        'Access and refresh JWT secrets must be different'
    );
}

if (
    env.GOOGLE_MAPS_ENABLED &&
    !env.GOOGLE_MAPS_API_KEY
) {
    throw new Error('Google Maps API key is required');
}

if (env.FIREBASE_ENABLED) {
    if (
        !env.FIREBASE_PROJECT_ID ||
        !env.FIREBASE_CLIENT_EMAIL ||
        !env.FIREBASE_PRIVATE_KEY
    ) {
        throw new Error(
            'Firebase credentials are required'
        );
    }
}

if (
    env.RUST_ENABLED &&
    env.RUST_SERVICE_TOKEN.length < 32
) {
    throw new Error(
        'Rust service token must have at least 32 characters'
    );
}
if (
    env.GOOGLE_AUTH_ENABLED &&
    !env.GOOGLE_AUTH_CLIENT_ID.endsWith(
        '.apps.googleusercontent.com'
    )
) {
    throw new Error(
        'Google Client ID không hợp lệ'
    );
}
module.exports = Object.freeze(env);