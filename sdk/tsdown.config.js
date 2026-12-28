import { defineConfig } from 'tsdown';

export default defineConfig([
    {
        entry: ['src/index.ts'],
        format: ['cjs', 'esm'],
        dts: true,
        outDir: 'dist',
    },
    {
        entry: { 'panic-control-sdk': 'src/game.ts' },
        format: 'esm',
        platform: 'browser',
        dts: false,
        outDir: 'dist',
        clean: false,
        fixedExtension: false,
        deps: { alwaysBundle: [/.*/] },
    },
]);
