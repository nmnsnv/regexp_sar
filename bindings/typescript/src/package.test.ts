import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import * as esm from 'regexp-sar';

const require = createRequire(import.meta.url);
const commonJS: unknown = require('regexp-sar');

function isSarPackage(value: unknown): value is typeof esm {
    return typeof value === 'object' && value !== null && 'RegexpSar' in value && typeof value.RegexpSar === 'function';
}
assert.ok(isSarPackage(commonJS));

for (const [format, pkg] of Object.entries({ esm, commonJS })) {
    await test(`${format} loads the bundled matcher`, async () => {
        const sar = new pkg.RegexpSar();
        const matches: string[] = [];
        const text = 'test 12 and 345';
        sar.addRegexp('\\d+', (start, end) => {
            matches.push(text.slice(start, end));
            sar.continueFrom(end);
        });
        await sar.match(text);
        assert.deepEqual(matches, ['12', '345']);
        sar.dispose();
    });
}
