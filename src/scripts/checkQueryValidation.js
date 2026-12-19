
'use strict';

const assert = require('node:assert/strict');

const fastify = require('fastify');

const {
    validate
} = require('../middleware/validate');

const {
    nearestStoresQuerySchema
} = require('../validators/store');

const {
    sanitizeMongoInput
} = require('../utils/sanitize');

async function main() {
    const app = fastify();

    app.setErrorHandler((error, request, reply) => {
        return reply
            .code(error.statusCode || 500)
            .send({
                success: false
            });
    });

    app.get('/test', {
        preHandler: [
            validate({
                query: nearestStoresQuerySchema
            })
        ]
    }, async request => {
        return {
            success: true,
            data: request.query
        };
    });

    const cases = [
        {
            name: 'Valid coordinates',
            url: '/test?latitude=10.7769&longitude=106.7009&radiusKm=10',
            expected: 200
        },
        {
            name: 'Default radius',
            url: '/test?latitude=10.7769&longitude=106.7009',
            expected: 200
        },
        {
            name: 'Invalid latitude',
            url: '/test?latitude=100&longitude=106.7009',
            expected: 400
        },
        {
            name: 'Invalid longitude',
            url: '/test?latitude=10.7769&longitude=200',
            expected: 400
        },
        {
            name: 'Invalid radius',
            url: '/test?latitude=10.7769&longitude=106.7009&radiusKm=100',
            expected: 400
        },
        {
            name: 'Missing latitude',
            url: '/test?longitude=106.7009',
            expected: 400
        },
        {
            name: 'Empty latitude',
            url: '/test?latitude=&longitude=106.7009',
            expected: 400
        },
        {
            name: 'MongoDB operator injection',
            url: '/test?latitude=10&longitude=106&%24ne=test',
            expected: 400
        },
        {
            name: 'MongoDB dotted key',
            url: '/test?latitude=10&longitude=106&user.role=MANAGER',
            expected: 400
        },
        {
            name: 'Unexpected query field',
            url: '/test?latitude=10&longitude=106&unknown=test',
            expected: 400
        },
        {
            name: 'Duplicate latitude',
            url: '/test?latitude=10&latitude=20&longitude=106',
            expected: 400
        }
    ];

    let passed = 0;

    try {
        for (const test of cases) {
            const response = await app.inject({
                method: 'GET',
                url: test.url
            });

            assert.equal(
                response.statusCode,
                test.expected,
                test.name
            );

            if (test.expected === 200) {
                const { data } = response.json();

                assert.equal(
                    typeof data.latitude,
                    'number'
                );

                assert.equal(
                    typeof data.longitude,
                    'number'
                );

                assert.equal(
                    data.radiusKm,
                    10
                );
            }

            console.log(`[OK] ${test.name}`);

            passed++;
        }

        const forbiddenKeys = [
            '__proto__',
            'prototype',
            'constructor',
            '$ne',
            'user.role'
        ];

        for (const key of forbiddenKeys) {
            const input = Object.fromEntries([
                [key, 'test']
            ]);

            assert.throws(() => {
                sanitizeMongoInput(input);
            });

            console.log(`[OK] Forbidden key: ${key}`);

            passed++;
        }

        assert.throws(() => {
            sanitizeMongoInput({
                nested: {
                    $ne: null
                }
            });
        });

        console.log('[OK] Nested MongoDB operator');

        passed++;

        console.log('\n============================');
        console.log(`Passed: ${passed}`);
        console.log('QUERY VALIDATION SUCCESSFUL');
        console.log('============================');

    } finally {
        await app.close();
    }
}

main().catch(error => {
    console.error('\nQUERY VALIDATION FAILED');
    console.error(error);
    process.exitCode = 1;
});
