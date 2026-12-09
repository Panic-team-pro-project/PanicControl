// Code rules from docs/GOOD_PRACTICE.md (section 2), errors in every package (eslint.config.js).

/** Source files of every package, a new package included (tests are excluded below). */
const sourceFiles = ['common/*/*.ts', '*/src/**/*.{ts,tsx}'];

/** React components may be longer than plain functions. */
const componentFiles = ['*/src/**/*.tsx'];

/** Files allowed to read environment variables. */
const configFiles = ['**/src/config.ts'];

const camelOrPascal = ['camelCase', 'PascalCase'];

const namingConvention = [
    { selector: 'default', format: ['camelCase'], leadingUnderscore: 'allow' },
    // PascalCase: React components and enum-like objects (`ServerEvents`, `ErrorCodes`).
    { selector: 'variable', format: camelOrPascal, leadingUnderscore: 'allow' },
    { selector: 'function', format: camelOrPascal },
    { selector: 'parameter', format: camelOrPascal, leadingUnderscore: 'allow' },
    { selector: 'typeLike', format: ['PascalCase'] },
    { selector: 'import', format: null },
    // Names imposed by something else: HTTP headers, CSS custom properties, wire payloads.
    {
        selector: ['objectLiteralProperty', 'typeProperty'],
        modifiers: ['requiresQuotes'],
        format: null,
    },
];

const envMessage = 'Read environment variables in config.ts only.';

/** @type {import('eslint').Linter.RulesRecord} */
const codeRules = {
    '@typescript-eslint/naming-convention': ['error', ...namingConvention],
    '@typescript-eslint/explicit-module-boundary-types': 'error',
    'max-classes-per-file': ['error', 1],
    'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
    'max-lines-per-function': ['error', { max: 75, skipBlankLines: true, skipComments: true }],
    'no-restricted-properties': [
        'error',
        { object: 'process', property: 'env', message: envMessage },
    ],
    'no-restricted-syntax': [
        'error',
        {
            selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
            message: envMessage,
        },
    ],
};

/** Flat-config blocks applying the code rules. */
export const codeRulesConfigs = [
    { files: sourceFiles, ignores: ['**/tests/**', '**/*.d.ts'], rules: codeRules },
    {
        files: componentFiles,
        rules: {
            'max-lines-per-function': [
                'error',
                { max: 100, skipBlankLines: true, skipComments: true },
            ],
        },
    },
    {
        files: configFiles,
        rules: { 'no-restricted-properties': 'off', 'no-restricted-syntax': 'off' },
    },
];
