import { fileURLToPath } from 'node:url';
import { build, type Plugin } from 'esbuild';

const MODULE_ID = 'virtual:service-worker-runtime';
const ENTRY = fileURLToPath(new URL('../src/sw/runtime.ts', import.meta.url));

async function bundleRuntime(): Promise<string> {
  const { outputFiles } = await build({
    entryPoints: [ENTRY],
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    globalName: 'nextPwaAuto',
    target: 'es2020',
    legalComments: 'none',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  return outputFiles[0].text;
}

export const esbuildRuntimePlugin: Plugin = {
  name: MODULE_ID,
  setup({ onResolve, onLoad }) {
    onResolve({ filter: new RegExp(`^${MODULE_ID}$`) }, ({ path }) => ({
      path,
      namespace: MODULE_ID,
    }));
    onLoad({ filter: /.*/, namespace: MODULE_ID }, async () => ({
      contents: await bundleRuntime(),
      loader: 'text',
      watchFiles: [ENTRY],
    }));
  },
};

export const viteRuntimePlugin = {
  name: MODULE_ID,
  resolveId: (id: string) => (id === MODULE_ID ? `\0${MODULE_ID}` : undefined),
  load: async (id: string) =>
    id === `\0${MODULE_ID}`
      ? `export default ${JSON.stringify(await bundleRuntime())};`
      : undefined,
};
