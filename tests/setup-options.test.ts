import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { updateNextConfig } from '../src/cli/init';
import { collectPWASetupChecks } from '../src/cli/setup-checks';
import { resolveConfig } from '../src/config';
import withPWAAuto from '../src/index';
import { generateManifest, writeManifest } from '../src/manifest';
import { generateServiceWorker } from '../src/sw/generator';
import type { NextConfig, PWAAutoConfig } from '../src/types';

const SHARED_VARIABLES = [
  'NEXT_PWA_AUTO_BASE_PATH',
  'NEXT_PWA_AUTO_DIR',
  'NEXT_PWA_AUTO_DISABLED',
  'NEXT_PWA_AUTO_NATIVE_MANIFEST',
  'NEXT_PWA_AUTO_THEME_COLOR',
];

describe('setup options', () => {
  let tmpDir: string;
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pwa-options-'));
    write('package.json', JSON.stringify({ name: 'options', dependencies: { next: '16.0.0' } }));
    write('public/_pwa/icons/icon-192x192.png', '');
    write('app/layout.tsx', '');
    vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('TURBOPACK', '1');
    for (const name of SHARED_VARIABLES) vi.stubEnv(name, undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function write(name: string, content: string) {
    const filePath = path.join(tmpDir, name);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content);
  }

  const read = (name: string) => fs.readFileSync(path.join(tmpDir, name), 'utf-8');
  const exists = (name: string) => fs.existsSync(path.join(tmpDir, name));

  async function build(options: PWAAutoConfig = {}, nextConfig: NextConfig = {}) {
    const config = withPWAAuto({ skipGeneratedIcons: true, ...options })(nextConfig);
    await config.headers();
    return config;
  }

  it('tells the head component about a custom folder and theme color', async () => {
    const { env, transpilePackages } = await build({
      pwaDir: 'pwa-files',
      manifest: { theme_color: '#166534' },
    });
    expect(env).toEqual({
      NEXT_PWA_AUTO_DIR: 'pwa-files',
      NEXT_PWA_AUTO_THEME_COLOR: '#166534',
    });
    expect(transpilePackages).toEqual(['next-pwa-auto']);
  });

  it('generates files without headers in a static export', async () => {
    const generateBuildId = vi.fn(async () => 'my-build');
    const config = withPWAAuto({ skipGeneratedIcons: true })({ output: 'export', generateBuildId });
    expect(config.headers).toBeUndefined();
    expect(await config.generateBuildId()).toBe('my-build');
    expect(exists('public/sw.js')).toBe(true);
    expect(exists('public/manifest.webmanifest')).toBe(true);
  });

  it('keeps the default build id in a static export', async () => {
    const config = withPWAAuto({ skipGeneratedIcons: true })({ output: 'export' });
    expect(await config.generateBuildId()).toBeNull();
  });

  describe('with a manifest in the app folder', () => {
    beforeEach(() => write('app/manifest.ts', 'export default () => ({ name: "Mine" });'));

    it('leaves the manifest to Next.js', async () => {
      const { env } = await build();
      expect(env).toEqual({ NEXT_PWA_AUTO_NATIVE_MANIFEST: '1' });
      expect(exists('public/manifest.webmanifest')).toBe(false);
      expect(exists('public/sw.js')).toBe(true);
    });

    it('removes the manifest an earlier build generated', () => {
      writeManifest(generateManifest(resolveConfig(), []), tmpDir);
      withPWAAuto()({});
      expect(exists('public/manifest.webmanifest')).toBe(false);
    });

    it('never removes a manifest the user wrote', () => {
      write('public/manifest.webmanifest', '{"name":"Mine"}');
      withPWAAuto()({});
      expect(read('public/manifest.webmanifest')).toBe('{"name":"Mine"}');
    });
  });

  describe('warnings', () => {
    it.each([
      [{ swDst: 'x.js' }, 'Unknown option "swDst"'],
      [{ workbox: { runtimeCaching: [] } }, 'Unknown option "workbox.runtimeCaching"'],
      [{ preset: 'fastest' }, 'Unknown preset "fastest"'],
      [{ cacheStrategies: { api: 'never' } }, 'Unknown strategy "never" in cacheStrategies.api'],
      [{ icon: './missing.png' }, 'Icon not found: ./missing.png'],
    ])('explains %j', async (options, message) => {
      await build(options as PWAAutoConfig);
      expect(warn.mock.calls.flat().join('\n')).toContain(message);
    });

    it('stays quiet when every option is valid', async () => {
      await build({ preset: 'static', cacheStrategies: { api: 'networkFirst' } });
      expect(warn).not.toHaveBeenCalled();
    });

    it('uses the default for an unknown strategy', () => {
      const cacheStrategies = { api: 'never' } as unknown as PWAAutoConfig['cacheStrategies'];
      expect(resolveConfig({ cacheStrategies }).cacheStrategies.api).toBe('networkOnly');
    });
  });

  it('loads extra scripts before the service worker starts', () => {
    generateServiceWorker(resolveConfig({ workbox: { importScripts: ['/push.js'] } }));
    expect(read('public/sw.js').startsWith('importScripts("/push.js");\n')).toBe(true);
  });

  it('stores opened pages unless cacheOnNavigation is off', async () => {
    await build({ manifest: { start_url: '/today' } });
    expect(read('public/_pwa/sw-register.js')).toContain('new URL("/today", location.href)');
    await build({ cacheOnNavigation: false });
    expect(read('public/_pwa/sw-register.js')).not.toContain('NEXT_PWA_AUTO_REMEMBER');
  });

  it('finds custom file names in the setup checks', async () => {
    write('public/pwa-files/icons/icon-192x192.png', '');
    fs.rmSync(path.join(tmpDir, 'public', '_pwa'), { recursive: true });
    await build({ pwaDir: 'pwa-files', swDest: 'worker.js' }, { basePath: '/docs' });
    const checks = collectPWASetupChecks(tmpDir, 'app');
    const getStatus = (label: string) => checks.find((check) => check.label === label)?.status;
    expect(getStatus('Service worker')).toBe('pass');
    expect(getStatus('Generated assets')).toBe('pass');
    expect(getStatus('Offline page')).toBe('pass');
  });

  it('keeps a type annotation next to the config it describes', () => {
    write(
      'next.config.js',
      '/** @type {import("next").NextConfig} */\nconst nextConfig = {};\n\nmodule.exports = nextConfig;\n'
    );
    updateNextConfig(tmpDir);
    expect(read('next.config.js')).toBe(
      "const withPWAAuto = require('next-pwa-auto').default;\n" +
        '/** @type {import("next").NextConfig} */\nconst nextConfig = {};\n\nmodule.exports = withPWAAuto()(nextConfig);\n'
    );
  });
});
