import { execFileSync } from 'node:child_process';
import { copyFile } from 'node:fs/promises';
import { build } from 'esbuild';

const functions = [
    '_malloc', '_free', '_sarwasm_createObject', '_sarwasm_addRegexp',
    '_sar_matchFrom', '_sar_matchAt', '_sar_continueFrom', '_sar_stopMatch', '_sar_freeObject',
];

execFileSync('emcc', [
    '-O3', '--no-entry', '-DSAR_UTF16', '-I../../src', '../../src/sarcore.c', 'src/wasm/binding.c',
    '-sALLOW_MEMORY_GROWTH=1', '-sABORTING_MALLOC=1', '-sSTACK_SIZE=262144', '-sINITIAL_MEMORY=524288',
    `-sEXPORTED_FUNCTIONS=${functions.join(',')}`, '-o', 'dist/sar.wasm',
], { stdio: 'inherit' });

// Inline the same binary in both entry points so bundlers need no WASM plugin or file server.
for (const format of ['esm', 'cjs'] as const) {
    await build({
        entryPoints: ['src/index.ts'],
        bundle: true,
        platform: 'neutral',
        format,
        loader: { '.wasm': 'binary' },
        target: 'es2022',
        outfile: format === 'esm' ? 'dist/index.js' : 'dist/index.cjs',
    });
}

await copyFile('dist/index.d.ts', 'dist/index.d.cts');
await copyFile('../../LICENSE.txt', 'dist/LICENSE.txt');
