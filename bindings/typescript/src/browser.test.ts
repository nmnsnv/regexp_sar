import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';

await test('the ESM entry runs in a browser without Node or a separate WASM request', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const requests: string[] = [];
        await page.route('**/*', async (route) => {
            const path = new URL(route.request().url()).pathname;
            requests.push(path);
            if (path === '/') {
                await route.fulfill({
                    contentType: 'text/html',
                    body: '<script type="importmap">{"imports":{"regexp-sar":"/index.js"}}</script>',
                });
            } else if (path === '/index.js') {
                await route.fulfill({ path: 'dist/index.js', contentType: 'text/javascript' });
            } else {
                await route.abort();
            }
        });
        await page.goto('https://sar.test/');
        const matches = await page.evaluate(async () => {
            const { RegexpSar } = await import('regexp-sar');
            const sar = await RegexpSar.create();
            const text = '🌿 שלום 1234 56';
            const results: string[] = [];
            for (const pattern of ['שלום', '\\d+']) {
                sar.addRegexp(pattern, (from, to) => {
                    results.push(text.slice(from, to));
                    sar.continueFrom(to);
                });
            }
            await sar.match(text);
            sar.dispose();
            return results;
        });
        assert.deepEqual(matches, ['שלום', '1234', '56']);
        assert.deepEqual(requests, ['/', '/index.js']);
    } finally {
        await browser.close();
    }
});
