import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import prettier from 'eslint-config-prettier';
import { cleanedPackages, codeRulesConfigs } from './eslint.codeRules.js';

export default tseslint.config(
    { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'] },

    js.configs.recommended,
    ...tseslint.configs.recommended,

    // Server (Node)
    {
        files: ['server/**/*.ts'],
        languageOptions: { globals: globals.node },
    },

    // SDK + common (browser & Node)
    {
        files: ['sdk/**/*.ts', 'common/**/*.ts'],
        languageOptions: { globals: { ...globals.browser, ...globals.node } },
    },

    // Frontend (React)
    {
        files: ['client_host/**/*.{ts,tsx}'],
        languageOptions: { globals: globals.browser },
        plugins: {
            'react-hooks': reactHooks,
            'react-refresh': reactRefresh,
        },
        rules: {
            ...reactHooks.configs.recommended.rules,
            'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
        },
    },

    // Config files
    {
        files: ['**/*.config.{js,ts}', '*.js'],
        languageOptions: { globals: globals.node },
    },

    // Shared rules
    {
        rules: {
            '@typescript-eslint/no-unused-vars': [
                'error',
                { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
            ],
        },
    },

    // Code rules (docs/GOOD_PRACTICE.md, section 2), as errors in the packages already cleaned up
    ...codeRulesConfigs(cleanedPackages, 'error'),

    // Must stay last: disables rules that conflict with Prettier
    prettier,
);
