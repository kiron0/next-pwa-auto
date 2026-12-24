import { defineConfig } from 'tsup';
import { esbuildRuntimePlugin } from './scripts/service-worker-runtime';

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/cli/index.ts',
    'src/head.tsx',
    'src/hooks.ts',
    'src/icons/generator.ts',
  ],
  format: ['cjs', 'esm'],
  dts: true,
  splitting: false,
  sourcemap: false,
  clean: true,
  external: ['next', 'next/script', 'webpack', 'sharp', 'chalk', 'commander', 'react', 'react-dom'],
  esbuildPlugins: [esbuildRuntimePlugin],
  esbuildOptions(options) {
    options.jsx = 'automatic';
  },
});
