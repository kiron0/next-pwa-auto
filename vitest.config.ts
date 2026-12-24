import { defineConfig } from 'vitest/config';
import { viteRuntimePlugin } from './scripts/service-worker-runtime';

const NODE_TESTS = [
  'tests/sw-output.test.ts',
  'tests/production-safety.test.ts',
  'tests/setup-options.test.ts',
];

export default defineConfig({
  plugins: [viteRuntimePlugin],
  test: {
    globals: true,
    testTimeout: 30000,
    projects: [
      {
        extends: true,
        test: {
          name: 'browser',
          environment: 'jsdom',
          include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
          exclude: NODE_TESTS,
        },
      },
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: NODE_TESTS,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: ['src/cli/**', 'src/types.ts'],
    },
  },
});
