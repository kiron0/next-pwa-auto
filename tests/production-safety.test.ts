import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { updateNextConfig, injectPWAHead } from '../src/cli/init';
import { resolveConfig } from '../src/config';
import withPWAAuto from '../src/index';
import { generateManifest, writeManifest } from '../src/manifest';
import { generateOfflinePage } from '../src/offline';
import { buildWorkboxOptions } from '../src/sw/webpack-plugin';

describe('production safety', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pwa-safety-'));
    fs.mkdirSync(path.join(tmpDir, 'public'));
    writePackage({ name: 'safety-test', dependencies: { next: '14.0.0' } });
    vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function writePackage(content: Record<string, unknown>) {
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify(content));
  }

  function buildManifest(themeColor: string) {
    const config = resolveConfig({ manifest: { theme_color: themeColor } });
    const outputPath = writeManifest(generateManifest(config, []), tmpDir);
    return JSON.parse(fs.readFileSync(outputPath, 'utf-8'));
  }

  describe('manifest', () => {
    it('applies config changes on later builds', () => {
      expect(buildManifest('#111111').theme_color).toBe('#111111');
      expect(buildManifest('#222222').theme_color).toBe('#222222');
    });

    it('keeps edits made to the generated file', () => {
      const outputPath = path.join(tmpDir, 'public', 'manifest.webmanifest');
      fs.writeFileSync(
        outputPath,
        JSON.stringify({ ...buildManifest('#111111'), name: 'My edited name' })
      );
      expect(buildManifest('#222222').name).toBe('My edited name');
    });

    it('merges a user manifest over the generated one', () => {
      fs.writeFileSync(
        path.join(tmpDir, 'public', 'manifest.json'),
        JSON.stringify({ name: 'From the user' })
      );
      const manifest = buildManifest('#333333');
      expect(manifest.name).toBe('From the user');
      expect(manifest.theme_color).toBe('#333333');
    });
  });

  it('escapes the app name in the offline page', () => {
    const outputPath = generateOfflinePage(
      resolveConfig({ manifest: { name: '<script>alert(1)</script>' } })
    )!;
    const html = fs.readFileSync(outputPath, 'utf-8');
    expect(html).not.toContain('<script>alert(1)');
    expect(html).toContain('&lt;script&gt;');
  });

  it.each([
    ['no-store, private', 200, false],
    ['private, max-age=60', 200, false],
    ['s-maxage=31536000', 200, true],
    ['', 0, true],
    ['', 500, false],
  ])(
    'decides whether to store a response with %j and status %i',
    async (header, status, isStored) => {
      const { runtimeCaching } = buildWorkboxOptions(resolveConfig({ preset: 'api-first' }));
      const cached = runtimeCaching.filter(({ options }: any) =>
        ['pages-cache', 'next-data-cache', 'images-cache', 'api-cache'].includes(options.cacheName)
      );
      expect(cached).toHaveLength(4);

      for (const { options } of cached) {
        const { cacheWillUpdate } = options.plugins[0];
        const run = new Function(`return (${cacheWillUpdate.toString()})`)();
        const response = { status, headers: new Headers({ 'Cache-Control': header }) };
        expect((await run({ response })) === response).toBe(isStored);
      }
    }
  );

  describe('bundler detection', () => {
    it('uses the installed Next.js version when the range has no number', () => {
      writePackage({ name: 'safety-test', dependencies: { next: 'latest' } });
      const nextDir = path.join(tmpDir, 'node_modules', 'next');
      fs.mkdirSync(nextDir, { recursive: true });
      fs.writeFileSync(
        path.join(nextDir, 'package.json'),
        JSON.stringify({ name: 'next', version: '16.2.0' })
      );
      const config = withPWAAuto()({});
      expect(config.webpack).toBeUndefined();
      expect(config.turbopack).toEqual({});
    });
  });

  it('supports function configs', async () => {
    const getConfig = withPWAAuto()(async (phase) => ({ reactStrictMode: phase === 'build' }));
    const config = await getConfig('build', {});
    expect(config.reactStrictMode).toBe(true);
    expect(typeof config.webpack).toBe('function');
  });

  it('turns the service worker on in development when asked', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(withPWAAuto()({}).env).toBeUndefined();
    expect(withPWAAuto({ disableInDev: false })({}).env).toEqual({ NEXT_PWA_AUTO_DEV: '1' });
    vi.stubEnv('NEXT_PWA', '1');
    expect(withPWAAuto()({ env: { A: '1' } }).env).toEqual({ A: '1', NEXT_PWA_AUTO_DEV: '1' });
  });

  describe('init', () => {
    const plugin = 'const withPWAAuto = () => (config) => ({ wrapped: config });\n';

    it.each([
      ['a wrapped config', 'const withX = (c) => c;\nexport default withX({ a: 1 });\n'],
      [
        'code after the export',
        'const nextConfig = { a: 1 };\nexport default nextConfig;\nexport const b = 1;\n',
      ],
      ['a trailing comment', 'const nextConfig = { a: 1 };\nexport default nextConfig; // main\n'],
      ['an inline object', 'export default {\n  a: 1,\n};\n'],
      ['no semicolon', 'const nextConfig = { a: 1 }\nexport default nextConfig'],
      [
        'a named default export',
        'const nextConfig = { a: 1 };\nexport { nextConfig as default };\n',
      ],
      [
        'an existing baseConfig',
        'const baseConfig = { a: 1 };\nexport default { ...baseConfig };\n',
      ],
    ])('keeps next.config valid with %s', async (_, source) => {
      const configPath = path.join(tmpDir, 'next.config.mjs');
      fs.writeFileSync(configPath, source);
      expect(updateNextConfig(tmpDir)).toBe('updated');

      const runnable = fs
        .readFileSync(configPath, 'utf-8')
        .replace("import withPWAAuto from 'next-pwa-auto';\n", plugin);
      expect(runnable).toContain(plugin);
      const modulePath = path.join(tmpDir, 'runnable.mjs');
      fs.writeFileSync(modulePath, runnable);
      const { default: config } = await import(pathToFileURL(modulePath).href);
      expect(config).toEqual({ wrapped: { a: 1 } });
    });

    it('keeps CommonJS configs valid', () => {
      const configPath = path.join(tmpDir, 'next.config.js');
      fs.writeFileSync(configPath, 'const withX = (c) => c;\nmodule.exports = withX({ a: 1 });\n');
      updateNextConfig(tmpDir);

      const module = { exports: {} };
      const requireStub = () => ({ default: () => (config: unknown) => ({ wrapped: config }) });
      new Function('module', 'require', fs.readFileSync(configPath, 'utf-8'))(module, requireStub);
      expect(module.exports).toEqual({ wrapped: { a: 1 } });
    });

    it('keeps directives first when adding the head component', () => {
      fs.mkdirSync(path.join(tmpDir, 'app'));
      const layoutPath = path.join(tmpDir, 'app', 'layout.tsx');
      fs.writeFileSync(
        layoutPath,
        "'use client';\n\nexport default ({ children }) => <html><body>{children}</body></html>;\n"
      );
      expect(injectPWAHead(tmpDir, 'app')).toBe('injected');
      const content = fs.readFileSync(layoutPath, 'utf-8');
      expect(content.startsWith("'use client';")).toBe(true);
      expect(content).toContain("import PWAHead from 'next-pwa-auto/head';");
    });
  });
});

describe('generated icons', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pwa-icons-'));
    fs.mkdirSync(path.join(tmpDir, 'public', '_pwa', 'icons'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'app'));
    fs.writeFileSync(path.join(tmpDir, 'public', '_pwa', 'icons', 'icon-192x192.png'), 'old');
    fs.writeFileSync(path.join(tmpDir, 'public', 'icon.png'), 'not an image');
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({ name: 'icons', dependencies: { next: '14.0.0' } })
    );
    vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('NODE_ENV', 'production');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function build(options = {}) {
    await withPWAAuto(options)({}).headers!();
    const manifestPath = path.join(tmpDir, 'public', 'manifest.webmanifest');
    return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')).icons;
  }

  it('keeps the existing icons when generation fails', async () => {
    expect(await build()).toHaveLength(1);
    expect(console.warn).toHaveBeenCalled();
    expect(fs.existsSync(path.join(tmpDir, 'public', '_pwa', 'icons', 'icon-192x192.png'))).toBe(
      true
    );
  });

  it('does not regenerate icons with skipGeneratedIcons', async () => {
    expect(await build({ skipGeneratedIcons: true })).toHaveLength(1);
    expect(console.warn).not.toHaveBeenCalled();
  });
});
