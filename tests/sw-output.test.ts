import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveConfig } from '../src/config';
import withPWAAuto from '../src/index';
import { generateServiceWorker } from '../src/sw/generator';
import { getSWRegisterScript } from '../src/sw/register';
import { buildWorkboxOptions, createSWWebpackPlugin } from '../src/sw/webpack-plugin';
import type { CachePreset, PWAAutoConfig } from '../src/types';

describe('service worker output', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pwa-sw-output-'));
    fs.mkdirSync(path.join(tmpDir, 'public'));
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({ name: 'sw-output', version: '1.0.0', dependencies: { next: '16.0.0' } })
    );
    vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function getSerializedPattern(config: PWAAutoConfig, cacheName: string) {
    const rule = buildWorkboxOptions(resolveConfig(config)).runtimeCaching.find(
      ({ options }: any) => options.cacheName === cacheName
    );
    return new Function(`return (${rule.urlPattern.toString()})`)();
  }

  function runWebpackPlugin(plugin: any, assets: Record<string, number>) {
    const tap = (run: (...args: any[]) => void) => run;
    const compilation = {
      outputOptions: { publicPath: '/_next/' },
      getAssets: () =>
        Object.entries(assets).map(([name, size]) => ({
          name,
          info: {},
          source: { size: () => size, buffer: () => Buffer.from(name) },
        })),
      hooks: { processAssets: { tap: (_: unknown, run: () => void) => tap(run)() } },
    };
    plugin.apply({
      webpack: { Compilation: { PROCESS_ASSETS_STAGE_REPORT: 5000 } },
      hooks: { thisCompilation: { tap: (_: unknown, run: any) => tap(run)(compilation) } },
    });
  }

  function runServiceWorker() {
    const source = fs.readFileSync(path.join(tmpDir, 'public', 'sw.js'), 'utf-8');
    const start = source.lastIndexOf('nextPwaAuto.start(');
    const { precache } = new Function(
      `var nextPwaAuto = { start: function (options) { return options; } }; return ${source.slice(start)}`
    )();
    const events: string[] = [];
    const skipWaiting = vi.fn();
    const scope: any = {
      addEventListener: (name: string) => events.push(name),
      skipWaiting,
      location: new URL('https://example.com/sw.js'),
      registration: { scope: 'https://example.com/', navigationPreload: {} },
    };
    const names = ['self', 'location', 'registration', 'addEventListener'];
    new Function(...names, source)(
      scope,
      scope.location,
      scope.registration,
      scope.addEventListener
    );
    return { events, skipWaiting, precached: precache as Array<{ url: string; revision: string }> };
  }

  it('writes the service worker to public', async () => {
    const swPath = await generateServiceWorker(resolveConfig());
    expect(swPath).toBe(path.join(tmpDir, 'public', 'sw.js'));

    const content = fs.readFileSync(swPath, 'utf-8');
    expect(content).toContain('/_pwa/offline.html');
    expect(content).toContain('pages-cache');
  });

  it('puts everything in one file', async () => {
    await generateServiceWorker(resolveConfig());
    expect(fs.readdirSync(path.join(tmpDir, 'public'))).toEqual(['sw.js']);
  });

  it('respects a custom swDest', async () => {
    await generateServiceWorker(resolveConfig({ swDest: 'worker.js' }));
    expect(fs.existsSync(path.join(tmpDir, 'public', 'worker.js'))).toBe(true);
  });

  it('leaves out the offline page when offline is disabled', async () => {
    const swPath = await generateServiceWorker(resolveConfig({ offline: false }));
    expect(fs.readFileSync(swPath, 'utf-8')).not.toContain('offline.html');
  });

  it.each<CachePreset>(['default', 'static', 'api-first', 'readonly', 'offline-first'])(
    'accepts the %s preset',
    async (preset) => {
      const swPath = await generateServiceWorker(resolveConfig({ preset }));
      expect(fs.existsSync(swPath)).toBe(true);
    }
  );

  it('never uses a preset that only reads an empty cache', () => {
    for (const preset of ['static', 'api-first', 'readonly', 'offline-first'] as const) {
      const { runtimeCaching } = buildWorkboxOptions(resolveConfig({ preset }));
      expect(runtimeCaching.map(({ handler }: any) => handler)).not.toContain('CacheOnly');
    }
  });

  it('only sets a network timeout for networkFirst', () => {
    const { runtimeCaching } = buildWorkboxOptions(resolveConfig({ preset: 'readonly' }));
    for (const { handler, options } of runtimeCaching) {
      if (handler !== 'NetworkFirst') expect(options.networkTimeoutSeconds).toBeUndefined();
    }
  });

  it('keeps route rules working after they are written to the file', () => {
    const matchesPage = getSerializedPattern(
      { include: ['/docs/**', /^\/blog\/\d+$/g], exclude: ['/docs/private/*'] },
      'pages-cache'
    );
    const visit = (pathname: string, mode = 'navigate') =>
      matchesPage({ url: new URL(pathname, 'https://example.com'), request: { mode } });

    expect(visit('/docs/guides/install')).toBe(true);
    expect(visit('/blog/42')).toBe(true);
    expect(visit('/blog/42')).toBe(true);
    expect(visit('/docs/private/keys')).toBe(false);
    expect(visit('/docs/login')).toBe(false);
    expect(visit('/about')).toBe(false);
    expect(visit('/docs/guides/install', 'cors')).toBe(false);
  });

  it('stores images from next/image', () => {
    const matchesImage = getSerializedPattern({}, 'images-cache');
    expect(matchesImage({ url: new URL('https://example.com/_next/image?url=%2Fa&w=64') })).toBe(
      true
    );
  });

  it.each([
    [undefined, 30],
    ['cacheFirst' as const, 1],
  ])('keeps pages with the %s strategy for %i days', (navigation, days) => {
    const cacheStrategies = navigation ? { navigation } : {};
    const [{ options }] = buildWorkboxOptions(resolveConfig({ cacheStrategies })).runtimeCaching;
    expect(options.expiration.maxAgeSeconds).toBe(days * 24 * 60 * 60);
  });

  it('stores scripts, styles and fonts for included pages', () => {
    const matches = (cacheName: string, pathname: string) =>
      getSerializedPattern(
        { include: ['/docs/**'] },
        cacheName
      )({ url: new URL(pathname, 'https://example.com') });
    expect(matches('static-assets-cache', '/_next/static/a.css')).toBe(true);
    expect(matches('fonts-cache', '/fonts/a.woff2')).toBe(true);
    expect(matches('images-cache', '/private/a.png')).toBe(false);
  });

  it('matches each request type after the rules are written to the file', () => {
    const url = (pathname: string) => ({ url: new URL(pathname, 'https://example.com') });
    expect(getSerializedPattern({}, 'images-cache')(url('/photo.webp'))).toBe(true);
    expect(getSerializedPattern({}, 'images-cache')(url('/photo'))).toBe(false);
    expect(getSerializedPattern({}, 'static-assets-cache')(url('/_next/static/a.js'))).toBe(true);
    expect(getSerializedPattern({}, 'api-cache')(url('/api/posts'))).toBe(true);
    expect(getSerializedPattern({}, 'api-cache')(url('/api/auth/session'))).toBe(false);
  });

  it('precaches only hashed browser files with the webpack plugin', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const options = { workbox: { maximumFileSizeToCacheInBytes: 1000 } };
    runWebpackPlugin(createSWWebpackPlugin(resolveConfig(options)), {
      'static/chunks/main-0123456789abcdef.js': 10,
      'static/chunks/app/[slug]/page-0123456789abcdef.js': 10,
      'static/build-id/_buildManifest.js': 10,
      'static/chunks/app/login/page-0123456789abcdef.js': 10,
      'static/chunks/main-0123456789abcdef.js.map': 10,
      'static/chunks/large-0123456789abcdef.js': 1001,
      'server/middleware-manifest.js': 10,
    });

    const entries = runServiceWorker().precached;
    expect(entries.map(({ url }) => url)).toEqual([
      '/_next/static/chunks/main-0123456789abcdef.js',
      '/_next/static/chunks/app/%5Bslug%5D/page-0123456789abcdef.js',
      '/_next/static/build-id/_buildManifest.js',
      '/_pwa/offline.html',
    ]);
    expect(entries.slice(0, 2).every(({ revision }) => revision === null)).toBe(true);
    expect(entries[2].revision).toMatch(/^[\da-f]{32}$/);
  });

  it('does not fail the build when the service worker cannot be written', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fs.mkdirSync(path.join(tmpDir, 'public', 'sw.js'));
    runWebpackPlugin(createSWWebpackPlugin(resolveConfig()), {});
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('Could not generate sw.js'),
      expect.any(String)
    );
  });

  it('installs every route in a real script', () => {
    generateServiceWorker(resolveConfig());
    const { events, skipWaiting } = runServiceWorker();
    expect(events).toEqual(expect.arrayContaining(['install', 'activate', 'fetch']));
    expect(skipWaiting).toHaveBeenCalledOnce();
  });

  it('waits for a message when skipWaiting is off', () => {
    generateServiceWorker(resolveConfig({ workbox: { skipWaiting: false } }));
    const { events, skipWaiting } = runServiceWorker();
    expect(skipWaiting).not.toHaveBeenCalled();
    expect(events).toContain('message');
  });

  it('works when the project path has an apostrophe', () => {
    const projectRoot = path.join(tmpDir, "o'brien");
    fs.mkdirSync(projectRoot);
    generateServiceWorker({ ...resolveConfig(), projectRoot });
    expect(fs.readFileSync(path.join(projectRoot, 'public', 'sw.js'), 'utf-8')).not.toContain(
      tmpDir
    );
  });

  it.each(['app', 'pages'])(
    'generates it for Turbopack builds with the %s router',
    async (router) => {
      fs.mkdirSync(path.join(tmpDir, router));
      vi.stubEnv('NODE_ENV', 'production');
      vi.spyOn(console, 'log').mockImplementation(() => undefined);
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      vi.spyOn(console, 'error').mockImplementation(() => undefined);

      const config = withPWAAuto()({});
      expect(config.webpack).toBeUndefined();
      await config.headers();

      expect(fs.existsSync(path.join(tmpDir, 'public', 'sw.js'))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, 'public', '_pwa', 'offline.html'))).toBe(true);
    }
  );

  it('registers right away when the page has already loaded', () => {
    const register = vi.fn(() => new Promise(() => undefined));
    const run = (readyState: string) => {
      const listeners: string[] = [];
      new Function('window', 'navigator', 'document', getSWRegisterScript())(
        { addEventListener: (name: string) => listeners.push(name) },
        { serviceWorker: { register, addEventListener: () => undefined } },
        { readyState }
      );
      return listeners;
    };

    expect(run('loading')).toEqual(['load']);
    expect(register).not.toHaveBeenCalled();
    expect(run('complete')).toEqual([]);
    expect(register).toHaveBeenCalledOnce();
  });

  describe('with basePath', () => {
    const { NEXT_PWA_AUTO_BASE_PATH } = process.env;

    beforeEach(() => {
      fs.mkdirSync(path.join(tmpDir, 'app'));
      fs.mkdirSync(path.join(tmpDir, 'public', '_pwa', 'icons'), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, 'public', '_pwa', 'icons', 'icon-192x192.png'), '');
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('NEXT_PWA_AUTO_BASE_PATH', NEXT_PWA_AUTO_BASE_PATH);
      vi.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    async function build(options: PWAAutoConfig = {}, nextConfig = {}) {
      const config = withPWAAuto(options)({
        basePath: '/docs',
        ...nextConfig,
      });
      const headers = await config.headers();
      const read = (name: string) => fs.readFileSync(path.join(tmpDir, 'public', name), 'utf-8');
      return { config, headers, manifest: JSON.parse(read('manifest.webmanifest')), read };
    }

    it('prefixes every generated URL', async () => {
      const { config, headers, manifest, read } = await build();
      expect(manifest).toMatchObject({ start_url: '/docs', scope: '/docs' });
      expect(manifest.icons.map(({ src }: any) => src)).toEqual([
        '/docs/_pwa/icons/icon-192x192.png',
      ]);
      expect(read('_pwa/sw-register.js')).toContain("register('/docs/sw.js', { scope: '/docs' })");
      expect(runServiceWorker().precached.map(({ url }) => url)).toEqual([
        '/docs/_pwa/offline.html',
      ]);
      expect(config.env.NEXT_PWA_AUTO_BASE_PATH).toBe('/docs');
      expect(config.transpilePackages).toEqual(['next-pwa-auto']);
      expect(headers.at(-1).headers).toContainEqual({
        key: 'Service-Worker-Allowed',
        value: '/docs',
      });
    });

    it('starts at the final address with trailingSlash', async () => {
      const { manifest } = await build({}, { trailingSlash: true });
      expect(manifest.start_url).toBe('/docs/');
    });

    it.each([
      ['/app', '/docs/app'],
      ['/docs/app/', '/docs/app/'],
      ['/docs', '/docs'],
    ])('resolves the scope %s to %s', async (scope, expected) => {
      expect((await build({ scope })).manifest.scope).toBe(expected);
    });

    it('matches routes inside the app and ignores neighbouring sites', () => {
      const config = { ...resolveConfig({ include: ['/', '/guide/*'] }), basePath: '/docs' };
      const { urlPattern } = buildWorkboxOptions(config).runtimeCaching[0];
      const visit = (pathname: string) =>
        urlPattern({
          url: new URL(pathname, 'https://example.com'),
          sameOrigin: true,
          request: { mode: 'navigate' },
        });
      expect(visit('/docs')).toBe(true);
      expect(visit('/docs/guide/install')).toBe(true);
      expect(visit('/guide/install')).toBe(false);
      expect(visit('/docs-old/guide/install')).toBe(false);
      expect(visit('/docs/login')).toBe(false);
    });
  });

  it('falls back to the default scope when the server does not allow a wider one', async () => {
    const register = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('scope'), { name: 'SecurityError' }))
      .mockReturnValue(new Promise(() => undefined));
    new Function('window', 'navigator', 'document', getSWRegisterScript('/docs/sw.js', '/docs'))(
      {},
      { serviceWorker: { register } },
      { readyState: 'complete' }
    );
    await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(2));
    expect(register).toHaveBeenLastCalledWith('/docs/sw.js');
  });
});
