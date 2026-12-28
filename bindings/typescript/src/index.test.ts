import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { RegexpSar, type SarRegexpCallback } from 'regexp-sar';

await test('matches the Python suite using the same callback weights', async () => {
    const fixtures: unknown = JSON.parse(execFileSync('python3', ['src/fixtures.py'], { encoding: 'utf8' }));
    assert.ok(Array.isArray(fixtures) && fixtures.length > 0);
    for (const fixture of fixtures) {
        assert.ok(Array.isArray(fixture));
        const row: unknown[] = fixture;
        const [patterns, text, expected] = row;
        assert.ok(Array.isArray(patterns) && typeof text === 'string' && typeof expected === 'number');
        const sar = new RegexpSar();
        let score = 0;
        for (const [index, pattern] of patterns.entries()) {
            assert.ok(typeof pattern === 'string');
            sar.addRegexp(pattern, () => { score += 2 ** index; });
        }
        await sar.match(text);
        assert.equal(score, expected, JSON.stringify(fixture));
        sar.dispose();
    }
});

await test('overlapping, anchored and offset matches use exclusive end positions', async () => {
    const sar = new RegexpSar();
    const hits: number[][] = [];
    sar.addRegexp('\\w+', (start, end) => hits.push([start, end]));
    await sar.match('abc');
    assert.deepEqual(hits.splice(0), [[0, 3], [1, 3], [2, 3]]);
    await sar.matchAt('abc', 1);
    assert.deepEqual(hits.splice(0), [[1, 3]]);
    await sar.matchFrom('abc', 1);
    assert.deepEqual(hits.splice(0), [[1, 3], [2, 3]]);
    await sar.matchAt('abc', 3);
    await sar.match('');
    assert.deepEqual(hits, []);
    sar.dispose();
});

await test('callbacks run synchronously and can skip ahead, rewind and stop', async () => {
    const sar = new RegexpSar();
    const text = 'one 23 four 5';
    const hits: string[] = [];
    const record: SarRegexpCallback = (from, to) => {
        hits.push(text.slice(from, to));
        if (hits.length === 4) {
            sar.stopMatch();
        } else {
            sar.continueFrom(hits.length === 2 ? 0 : to);
        }
    };
    sar.addRegexp('\\a+', record);
    sar.addRegexp('\\d+', record);
    const result = sar.match(text);
    assert.deepEqual(hits, ['one', '23', 'one', '23']);
    await result;
    sar.dispose();
});

await test('multiple callbacks at the same position finish even after stopMatch', async () => {
    const sar = new RegexpSar();
    const calls: string[] = [];
    sar.addRegexp('a', () => {
        calls.push('first');
        sar.stopMatch();
    });
    sar.addRegexp('a', () => calls.push('second'));
    sar.addRegexp('ab', () => calls.push('longer'));
    await sar.match('ababa');
    assert.deepEqual(calls, ['first', 'second', 'longer']);
    sar.dispose();
});

await test('positive and negated edges with the same literal remain distinct', async () => {
    const sar = new RegexpSar();
    const calls: string[] = [];
    sar.addRegexp('a', (i) => calls.push('positive ' + i));
    sar.addRegexp('\\^a', (i) => calls.push('negative ' + i));
    await sar.match('ab');
    assert.deepEqual(calls, ['positive 0', 'negative 1']);
    sar.dispose();
});

await test('uses JS string offsets for BMP, supplementary and embedded NUL characters', async () => {
    const sar = new RegexpSar();
    const text = '🦊 שלום\0a42';
    const hits: [string, number, number][] = [];
    for (const pattern of ['שלום', '🦊', '\0', '\\w+']) {
        sar.addRegexp(pattern, (from, to) => {
            hits.push([text.slice(from, to), from, to]);
            sar.continueFrom(to);
        });
    }
    await sar.match(text);
    assert.deepEqual(hits, [['🦊', 0, 2], ['שלום', 3, 7], ['\0', 7, 8], ['a42', 8, 11]]);
    sar.dispose();
});

await test('callback errors stop dispatch, preserve the error and leave the matcher reusable', async () => {
    const sar = new RegexpSar();
    const error = new Error('callback failed');
    let calls = 0;
    sar.addRegexp('ab?c', () => {
        if (++calls === 1) {
            throw error;
        }
    });
    sar.addRegexp('ac', () => { calls++; });
    await assert.rejects(sar.match('ac ac'), (reason: unknown) => reason === error);
    assert.equal(calls, 1);
    await sar.match('abc ac');
    assert.equal(calls, 4);
    sar.dispose();
});

await test('prevents same-instance reentry and mutation while allowing a second scanner', async () => {
    const first = new RegexpSar();
    const second = await RegexpSar.create();
    let nested: Promise<void> | undefined;
    let hits = 0;
    second.addRegexp('b+', () => { hits++; });
    first.addRegexp('a', (_, end) => {
        assert.throws(() => first.match('a'), /re-enter/);
        assert.throws(() => first.addRegexp('x', () => {}), /modify/);
        assert.throws(() => first.dispose(), /during/);
        nested = second.matchAt('abbb', end);
    });
    await first.match('a');
    await nested;
    assert.equal(hits, 1);
    first.dispose();
    second.dispose();
});

await test('checks inputs and scan control lifetime, and disposes idempotently', () => {
    const sar = new RegexpSar();
    assert.throws(() => sar.addRegexp('', () => {}), RangeError);
    assert.throws(() => sar.continueFrom(0), /callback/);
    assert.throws(() => sar.stopMatch(), /callback/);
    for (const index of [-1, 0.5, NaN, Infinity, 2 ** 31]) {
        assert.throws(() => sar.matchAt('text', index), RangeError);
        assert.throws(() => sar.matchFrom('text', index), RangeError);
    }
    sar.dispose();
    sar.dispose();
    assert.throws(() => sar.match('text'), /disposed/);
    assert.throws(() => sar.addRegexp('x', () => {}), /disposed/);
});

await test('can allocate new strings and patterns after memory growth', async () => {
    const sar = new RegexpSar();
    const indices: number[] = [];
    sar.addRegexp('!', (start) => indices.push(start));
    await sar.match('x'.repeat(1_000_000) + '!');
    sar.addRegexp('b', (start) => indices.push(start));
    await sar.match('!b');
    assert.deepEqual(indices, [1_000_000, 0, 1]);
    sar.dispose();
});

await test('dispatches the right callback across thousands of common prefixes', async () => {
    const sar = new RegexpSar();
    const hits: number[] = [];
    for (let i = 0; i < 10_000; i++) {
        sar.addRegexp('key' + i.toString().padStart(5, '0'), () => hits.push(i));
    }
    await sar.match('key09999 key00123 key00000');
    assert.deepEqual(hits, [9999, 123, 0]);
    sar.dispose();
});
