// Code rules from docs/GOOD_PRACTICE.md (section 2), applied package by package during the cleanup.
// eslint.config.js applies them as errors to the packages listed in `cleanedPackages`;
// eslint.cleanup.config.js reports them as warnings everywhere (`npm run lint:cleanup`).

/** Packages already cleaned up: the code rules are errors there. Add each package once it is done. */
export const cleanedPackages = ['common', 'server', 'sdk', 'client_host'];

/** Source files of a package (tests and config files excluded). */
export function sourceFiles(pkg) {
    return pkg === 'common' ? ['common/*/*.ts'] : [`${pkg}/src/**/*.{ts,tsx}`];
}

/** Files allowed to read environment variables. */
export const configFiles = ['**/src/config.ts'];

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

/**
 * @param {'error' | 'warn'} level
 * @returns {import('eslint').Linter.RulesRecord}
 */
export function codeRules(level) {
    return {
        '@typescript-eslint/naming-convention': [level, ...namingConvention],
        '@typescript-eslint/explicit-module-boundary-types': level,
        'max-classes-per-file': [level, 1],
        'max-lines': [level, { max: 300, skipBlankLines: true, skipComments: true }],
        'max-lines-per-function': [level, { max: 75, skipBlankLines: true, skipComments: true }],
        'no-restricted-properties': [
            level,
            {
                object: 'process',
                property: 'env',
                message: 'Read environment variables in config.ts only.',
            },
        ],
        'no-restricted-syntax': [
            level,
            {
                selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
                message: 'Read environment variables in config.ts only.',
            },
        ],
    };
}

/** React components may be longer than plain functions. */
export function componentRules(level) {
    return {
        'max-lines-per-function': [level, { max: 100, skipBlankLines: true, skipComments: true }],
    };
}

/** Flat-config blocks applying the code rules to `packages` at `level`. */
export function codeRulesConfigs(packages, level) {
    if (packages.length === 0) {
        return [];
    }
    return [
        {
            files: packages.flatMap(sourceFiles),
            ignores: ['**/tests/**', '**/*.d.ts'],
            rules: codeRules(level),
        },
        { files: packages.map((pkg) => `${pkg}/src/**/*.tsx`), rules: componentRules(level) },
        {
            files: configFiles,
            rules: { 'no-restricted-properties': 'off', 'no-restricted-syntax': 'off' },
        },
    ];
}
