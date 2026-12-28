import { fileURLToPath } from 'node:url';
import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));

// Unicode escapes keep path separators out of esquery's regular-expression delimiters.
const localPath = '/^(\\.|\\u002F|\\u005C|file:|[A-Za-z]:)/';
const localImports = [
    `ImportDeclaration[source.value=${localPath}]`,
    `ExportNamedDeclaration[source.value=${localPath}]`,
    `ExportAllDeclaration[source.value=${localPath}]`,
    `ImportExpression[source.value=${localPath}]`,
    `TSImportType[source.value=${localPath}]`,
    `TSExternalModuleReference[expression.value=${localPath}]`,
    `CallExpression[callee.name='require'][arguments.0.value=${localPath}]`,
].map((selector) => ({
    selector,
    message: 'Use an @/ alias for project modules; relative and absolute file imports are forbidden.',
}));

const configs = defineConfig(
    globalIgnores(['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/.git/**']),
    {
        files: ['**/*.{ts,tsx,mts,cts}'],
        extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
        languageOptions: {
            parserOptions: {
                projectService: { allowDefaultProject: ['src/lint-fixture.tsx'] },
                tsconfigRootDir: projectRoot,
            },
        },
        plugins: {
            '@stylistic': stylistic,
        },
        linterOptions: {
            reportUnusedDisableDirectives: 'error',
        },
        rules: {
            '@stylistic/indent': ['error', 4, { SwitchCase: 1 }],
            '@stylistic/jsx-indent-props': ['error', 4],
            '@stylistic/no-tabs': 'error',
            '@stylistic/max-len': ['error', {
                code: 120,
                comments: 120,
                tabWidth: 4,
                ignoreComments: false,
                ignoreTrailingComments: false,
                ignoreUrls: false,
                ignoreStrings: false,
                ignoreTemplateLiterals: false,
                ignoreRegExpLiterals: false,
            }],
            '@typescript-eslint/no-explicit-any': 'error',
            '@typescript-eslint/consistent-type-imports': ['error', { disallowTypeAnnotations: false }],
            'no-restricted-syntax': [
                'error',
                ...localImports,
                {
                    selector: ':matches(TSAsExpression, TSTypeAssertion)'
                        + '[expression.typeAnnotation.type="TSUnknownKeyword"]',
                    message: 'Narrow or validate the value instead of casting through unknown.',
                },
                {
                    selector: 'ImportExpression[source.type!="Literal"]',
                    message: 'Use a literal module specifier so the alias policy can be checked.',
                },
            ],
        },
    },
    {
        files: ['**/*.{js,jsx,mjs,cjs}'],
        rules: {
            'no-restricted-syntax': ['error', {
                selector: 'Program',
                message: 'Write project code and executable configuration in TypeScript.',
            }],
        },
    },
    {
        files: ['**/*.{ts,tsx,mts,cts}'],
        ignores: ['src/**'],
        languageOptions: {
            parserOptions: { projectService: false },
        },
        extends: [tseslint.configs.disableTypeChecked],
        rules: {
            'no-restricted-syntax': ['error', {
                selector: 'Program',
                message: 'Keep project code, tests, and executable configuration under src/.',
            }],
        },
    },
);

// Editor discovery and --config resolve globs differently unless the base is explicit.
export default configs.map((config) => ({ ...config, basePath: projectRoot }));
