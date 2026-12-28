import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const eslint = new ESLint({ overrideConfigFile: 'src/eslint.config.ts' });
const filePath = 'src/eslint.config.test.ts';

const invalidCases = [
    ['as any', 'export const value = 1 as any;', '@typescript-eslint/no-explicit-any'],
    ['angle-bracket any', 'export const value = <any>1;', '@typescript-eslint/no-explicit-any'],
    ['unknown bridge', 'export const value = 1 as unknown as string;', 'no-restricted-syntax'],
    ['parenthesized bridge', 'export const value = (1 as unknown) as string;', 'no-restricted-syntax'],
    ['multiline bridge', 'export const value = (1 as\n    unknown) as string;', 'no-restricted-syntax'],
    ['angle-bracket bridge', 'export const value = <string><unknown>1;', 'no-restricted-syntax'],
    ['mixed assertion bridge', 'export const value = (<unknown>1) as string;', 'no-restricted-syntax'],
    ['relative import', "import './project';", 'no-restricted-syntax'],
    ['parent import', "import '../project';", 'no-restricted-syntax'],
    ['directory import', "import '..';", 'no-restricted-syntax'],
    ['absolute import', "import '/src/project';", 'no-restricted-syntax'],
    ['file URL import', "import 'file:///tmp/project.ts';", 'no-restricted-syntax'],
    ['Windows import', "import 'C:/project/module';", 'no-restricted-syntax'],
    ['relative named export', "export { name } from './project';", 'no-restricted-syntax'],
    ['relative star export', "export * from '../project';", 'no-restricted-syntax'],
    ['dynamic import', "export const module = import('./project');", 'no-restricted-syntax'],
    ['template import', 'export const module = import(`./project`);', 'no-restricted-syntax'],
    ['computed import', "const path = './project'; export const module = import(path);", 'no-restricted-syntax'],
    ['import type', "export type Name = import('./project').Name;", 'no-restricted-syntax'],
    ['require import', "export const module = require('./project');", 'no-restricted-syntax'],
    ['two-space indent', 'export function value() {\n  return 1;\n}', '@stylistic/indent'],
    ['tab indent', 'export function value() {\n\treturn 1;\n}', '@stylistic/no-tabs'],
    ['121-character comment', '// ' + 'x'.repeat(118), '@stylistic/max-len'],
    ['long string', "export const value = '" + 'x'.repeat(120) + "';", '@stylistic/max-len'],
    ['long URL', '// https://example.com/' + 'x'.repeat(120), '@stylistic/max-len'],
] as const;

for (const [name, code, rule] of invalidCases) {
    await test(`lint rejects ${name}`, async () => {
        const results = await eslint.lintText(code, { filePath });
        const messages = results.flatMap((result) => result.messages);

        assert.ok(messages.some((message) => message.ruleId === rule), JSON.stringify(messages));
    });
}

const validCases = [
    ['package import', "export { ESLint } from 'eslint';"],
    ['Node builtin', "export { resolve } from 'node:path';"],
    ['alias import', "import { RegexpSar } from '@/index'; export const name = RegexpSar;"],
    ['alias export', "export { RegexpSar } from '@/index';"],
    ['alias dynamic import', "export const module = import('@/index');"],
    ['alias type import', "export type Project = typeof import('@/index');"],
    ['ordinary unknown', 'export const value: unknown = 1;'],
    ['const assertion', "export const status = 'ok' as const;"],
    ['four-space indent', 'export function value() {\n    return 1;\n}'],
    ['120-character comment', '// ' + 'x'.repeat(117)],
] as const;

for (const [name, code] of validCases) {
    await test(`lint accepts ${name}`, async () => {
        const results = await eslint.lintText(code, { filePath });
        const messages = results.flatMap((result) => result.messages);

        assert.deepEqual(messages, []);
    });
}

await test('lint rejects TypeScript outside src', async () => {
    const results = await eslint.lintText('export const value = 1;', { filePath: 'outside.ts' });

    assert.ok(results.some((result) => result.messages.some((message) => message.ruleId === 'no-restricted-syntax')));
});

await test('lint rejects JavaScript source', async () => {
    const results = await eslint.lintText('export const value = 1;', { filePath: 'src/example.js' });

    assert.ok(results.some((result) => result.messages.some((message) => message.ruleId === 'no-restricted-syntax')));
});

await test('lint rejects two-space JSX indentation', async () => {
    const code = 'export function View() {\n    return (\n      <div>\n        <span />\n      </div>\n    );\n}';
    const results = await eslint.lintText(code, { filePath: 'src/lint-fixture.tsx' });

    assert.ok(results.some((result) => result.messages.some((message) => message.ruleId === '@stylistic/indent')));
});

const discoveryModes = [
    ['project root', new URL('../', import.meta.url)],
    ['source directory', new URL('./', import.meta.url)],
] as const;

for (const [name, directory] of discoveryModes) {
    const discoveredEslint = new ESLint({ cwd: fileURLToPath(directory) });
    const jsxPath = fileURLToPath(new URL('./lint-fixture.tsx', import.meta.url));
    const sourcePath = fileURLToPath(new URL('./index.ts', import.meta.url));

    await test(`lint accepts package source with automatic discovery from ${name}`, async () => {
        const results = await discoveredEslint.lintFiles([sourcePath]);

        assert.deepEqual(results.flatMap((result) => result.messages), []);
    });

    await test(`lint enforces alias imports with automatic discovery from ${name}`, async () => {
        const results = await discoveredEslint.lintText("import './app';", { filePath: sourcePath });
        const messages = results.flatMap((result) => result.messages);

        assert.ok(messages.some((message) => message.message.startsWith('Use an @/ alias')));
        assert.ok(messages.every((message) => !message.message.includes('under src/')));
    });

    await test(`lint enforces JSX indentation with automatic discovery from ${name}`, async () => {
        const code = 'export function View() {\n    return (\n      <div />\n    );\n}';
        const results = await discoveredEslint.lintText(code, { filePath: jsxPath });
        const messages = results.flatMap((result) => result.messages);

        assert.ok(messages.some((message) => message.ruleId === '@stylistic/indent'));
    });
}
