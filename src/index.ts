import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as fs from 'fs';
import * as path from 'path';
import { shareWithClient } from './client-env';
import {
  applyBasePath,
  getPublicDir,
  getPwaOutputDir,
  isNextProject,
  readJsonFile,
  resolveConfig,
} from './config';
import { ensureDir, findSourceIcon } from './icons/utils';
import {
  findNativeManifest,
  generateManifest,
  removeGeneratedManifest,
  writeManifest,
} from './manifest';
import { generateOfflinePage } from './offline';
import {
  createSWWebpackPlugin,
  generateServiceWorker,
  generateSWRegisterFile,
  isServiceWorkerEnabled,
  reportServiceWorker,
} from './sw';
import {
  ConfigWrapper,
  ManifestIcon,
  NextConfig,
  NextConfigFunction,
  PWAAutoConfig,
  ResolvedConfig,
  WebAppManifest,
} from './types';
import { getConfigWarnings } from './validate';

type BundlerMode = 'webpack' | 'turbopack';

function withPWAAuto(pwaConfig: PWAAutoConfig = {}): ConfigWrapper {
  let config = resolveConfig(pwaConfig);
  if (!isNextProject(config.projectRoot)) {
    throw new Error(
      'next-pwa-auto only works in a Next.js project. Ensure Next.js is installed and run this from a Next.js app directory.'
    );
  }

  const nativeManifest = findNativeManifest(config.projectRoot);
  let warningsReported = false;
  let preBuildComplete = false;
  let serviceWorkerComplete = false;

  const getBundlerMode = (nextConfig: NextConfig): BundlerMode => {
    const args = process.argv.map((arg) => arg.toLowerCase());
    if (args.includes('--webpack')) return 'webpack';
    if (args.includes('--turbopack') || args.includes('--turbo')) return 'turbopack';
    if (process.env.TURBOPACK) return 'turbopack';

    if (typeof nextConfig.webpack === 'function') return 'webpack';
    if (nextConfig.turbopack) return 'turbopack';

    const nextMajor = getProjectNextMajor(config.projectRoot);
    if (nextMajor === null) return 'webpack';
    return nextMajor >= 16 ? 'turbopack' : 'webpack';
  };

  const reportWarningsOnce = () => {
    if (warningsReported) return;
    warningsReported = true;
    for (const warning of getConfigWarnings(pwaConfig, config.projectRoot)) {
      console.warn(`[next-pwa-auto] ${String.fromCodePoint(0x26a0, 0xfe0f)}  ${warning}`);
    }
  };

  const runPreBuildOnce = (dev: boolean) => {
    reportWarningsOnce();
    if (preBuildComplete) return;
    if (dev && !isServiceWorkerEnabled(config)) return;
    runPreBuildTasks(config);
    preBuildComplete = true;
  };

  const generateServiceWorkerOnce = () => {
    if (serviceWorkerComplete || !isServiceWorkerEnabled(config)) return;
    serviceWorkerComplete = true;
    reportServiceWorker(config, () => generateServiceWorker(config));
  };

  const applyConfig = (nextConfig: NextConfig): NextConfig => {
    config = applyBasePath(config, nextConfig);
    nextConfig = shareWithClient(nextConfig, config);
    if (config.disable) return nextConfig;
    if (nativeManifest) removeGeneratedManifest(config.projectRoot);

    const bundler = getBundlerMode(nextConfig);
    const isDev = process.env.NODE_ENV === 'development';
    const runsInDev = isDev && isServiceWorkerEnabled(config);
    const isStaticExport = nextConfig.output === 'export' && !isDev;
    if (runsInDev) {
      nextConfig = { ...nextConfig, env: { ...nextConfig.env, NEXT_PWA_AUTO_DEV: '1' } };
    }
    const withTurbopackConfig = normalizeTurbopackConfig(nextConfig.turbopack);

    const withHeaders = async () => {
      const existingHeaders =
        typeof nextConfig.headers === 'function' ? await nextConfig.headers() : [];
      if (process.env.NODE_ENV !== 'test') {
        runPreBuildOnce(isDev);
        if (bundler === 'turbopack' || isDev) generateServiceWorkerOnce();
      }
      return [
        ...existingHeaders,
        {
          source: '/manifest.webmanifest',
          headers: [
            {
              key: 'Content-Type',
              value: 'application/manifest+json',
            },
            {
              key: 'Cache-Control',
              value: 'public, max-age=0, must-revalidate',
            },
          ],
        },
        {
          source: `/${config.swDest}`,
          headers: [
            {
              key: 'Cache-Control',
              value: 'public, max-age=0, must-revalidate',
            },
            {
              key: 'Service-Worker-Allowed',
              value: config.scope,
            },
          ],
        },
      ];
    };

    if (bundler === 'webpack') {
      return {
        ...nextConfig,
        webpack(webpackConfig: any, context: any) {
          const { isServer, dev } = context;
          if (typeof nextConfig.webpack === 'function') {
            webpackConfig = nextConfig.webpack(webpackConfig, context);
          }
          if (isServer) return webpackConfig;
          if (dev) return webpackConfig;
          runPreBuildOnce(dev);
          const swPlugin = createSWWebpackPlugin(config);
          if (swPlugin) {
            webpackConfig.plugins.push(swPlugin);
          }
          return webpackConfig;
        },
        ...(withTurbopackConfig ? { turbopack: withTurbopackConfig } : {}),
        ...(isStaticExport ? {} : { headers: withHeaders }),
      };
    }

    const generateDuringExport = async () => {
      runPreBuildOnce(false);
      generateServiceWorkerOnce();
      return (await nextConfig.generateBuildId?.()) ?? null;
    };

    return {
      ...nextConfig,
      ...(withTurbopackConfig ? { turbopack: withTurbopackConfig } : { turbopack: {} }),
      ...(isStaticExport ? { generateBuildId: generateDuringExport } : { headers: withHeaders }),
    };
  };

  return ((nextConfig: NextConfig | NextConfigFunction = {}) => {
    if (typeof nextConfig !== 'function') return applyConfig(nextConfig);
    const getConfig = nextConfig as NextConfigFunction;
    return async (phase: string, context: unknown) =>
      applyConfig((await getConfig(phase, context)) ?? {});
  }) as ConfigWrapper;
}

function getProjectNextMajor(projectRoot: string): number | null {
  try {
    const packageJsonPath = path.join(projectRoot, 'package.json');
    const nextVersion =
      getInstalledNextVersion(packageJsonPath) ?? getDeclaredNextVersion(packageJsonPath);
    const match = nextVersion?.match(/\d+/);
    return match ? Number(match[0]) : null;
  } catch {
    return null;
  }
}

function getInstalledNextVersion(packageJsonPath: string): string | null {
  try {
    const nextPackagePath = createRequire(packageJsonPath).resolve('next/package.json');
    return readJsonFile(nextPackagePath).version;
  } catch {
    return null;
  }
}

function getDeclaredNextVersion(packageJsonPath: string): string | null {
  const { dependencies, devDependencies } = readJsonFile(packageJsonPath);
  const version = dependencies?.next || devDependencies?.next;
  return typeof version === 'string' ? version : null;
}

function normalizeTurbopackConfig(turbopackConfig: NextConfig['turbopack']): any | null {
  if (!turbopackConfig) {
    return null;
  }
  if (typeof turbopackConfig === 'function') {
    return (config: any, options: any) => {
      const maybeConfig = turbopackConfig(config, options);
      return maybeConfig || config;
    };
  }
  return { ...turbopackConfig };
}

function runPreBuildTasks(config: ResolvedConfig): void {
  console.log('');
  console.log('[next-pwa-auto]  ' + String.fromCodePoint(0x1f680) + ' Generating PWA assets...');
  const publicDir = getPublicDir(config.projectRoot);
  const pwaDir = getPwaOutputDir(config);
  ensureDir(pwaDir);
  let icons: ManifestIcon[] = [];
  const iconsDir = path.join(pwaDir, 'icons');
  const existingIcons = fs.existsSync(iconsDir)
    ? fs.readdirSync(iconsDir).filter((f) => f.endsWith('.png'))
    : [];
  const forceRegenIcons = process.env.NEXT_PWA_AUTO_FORCE_ICON_REGEN === '1';
  const hasSource = Boolean(config.icon) || Boolean(findSourceIcon(publicDir));
  const shouldGenerateFromSource = forceRegenIcons || (hasSource && !config.skipGeneratedIcons);
  const shouldPreserveIcons = existingIcons.length > 0 && !shouldGenerateFromSource;
  const shouldGenerateIcons = existingIcons.length === 0 || shouldGenerateFromSource;

  if (fs.existsSync(iconsDir)) {
    icons = existingIcons.map((filename) => {
      const match = filename.match(/^icon-(\d+)x(\d+)(-maskable)?(?:-([a-z0-9-]+))?\.png$/i);
      if (match) {
        return {
          src: `${config.basePath}/${config.pwaDir}/icons/${filename}`,
          sizes: `${match[1]}x${match[2]}`,
          type: 'image/png',
          purpose: match[3] ? ('maskable' as const) : ('any' as const),
        };
      }
      return {
        src: `${config.basePath}/${config.pwaDir}/icons/${filename}`,
        sizes: '192x192',
        type: 'image/png',
      };
    });
  }
  if (shouldGenerateIcons) {
    const generatedIcons = scheduleIconGeneration(config);
    if (generatedIcons.length > 0) {
      const generatedFiles = new Set(generatedIcons.map(({ src }) => path.basename(src)));
      existingIcons
        .filter((iconFile) => !generatedFiles.has(iconFile))
        .forEach((iconFile) => fs.rmSync(path.join(iconsDir, iconFile), { force: true }));
      icons = generatedIcons;
    }
  } else if (shouldPreserveIcons) {
    console.log(
      '[next-pwa-auto] ' + String.fromCodePoint(0x267b) + ' Reusing existing generated icons.'
    );
  }
  const manifest = generateManifest(config, icons);
  const startUrl = createManifest(config, manifest);
  generateOfflinePage(config);
  const registerScript = generateSWRegisterFile(
    `${config.basePath}/${config.swDest}`,
    config.scope,
    config.cacheOnNavigation ? startUrl : null
  );
  const registerPath = path.join(pwaDir, 'sw-register.js');
  fs.writeFileSync(registerPath, registerScript, 'utf-8');
  console.log(
    '[next-pwa-auto] ' + String.fromCodePoint(0x2705) + ' Generated SW registration script'
  );
  console.log('[next-pwa-auto] ' + String.fromCodePoint(0x2705) + ' PWA assets ready');
  console.log('');
}

function createManifest(config: ResolvedConfig, manifest: WebAppManifest): string {
  const nativeManifest = findNativeManifest(config.projectRoot);
  if (nativeManifest) {
    console.log(
      `[next-pwa-auto] ${String.fromCodePoint(0x2139, 0xfe0f)}  Using ${nativeManifest}. List the icons from public/${config.pwaDir}/icons in it.`
    );
    return manifest.start_url;
  }

  const outputPath = writeManifest(manifest, config.projectRoot);
  console.log(
    '[next-pwa-auto] ' + String.fromCodePoint(0x2705) + ' Generated manifest.webmanifest'
  );
  return readJsonFile(outputPath).start_url;
}

const ICON_WORKER = `
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { config, outputPath } = JSON.parse(fs.readFileSync(0, 'utf-8'));
const projectRequire = createRequire(path.join(config.projectRoot, 'package.json'));
const packageDistDir = path.dirname(projectRequire.resolve('next-pwa-auto'));
const { generateIcons } = require(path.join(packageDistDir, 'icons', 'generator.js'));

generateIcons(config).then(
  ({ icons }) => fs.writeFileSync(outputPath, JSON.stringify(icons)),
  (error) => {
    console.error(error);
    process.exitCode = 1;
  }
);
`;

function scheduleIconGeneration(config: ResolvedConfig): ManifestIcon[] {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'next-pwa-auto-'));
  const outputPath = path.join(tempDir, 'icons.json');
  try {
    execFileSync(process.execPath, ['-e', ICON_WORKER], {
      cwd: config.projectRoot,
      input: JSON.stringify({ config, outputPath }),
      stdio: ['pipe', 'inherit', 'inherit'],
      timeout: 30000,
    });
    return JSON.parse(fs.readFileSync(outputPath, 'utf-8')) as ManifestIcon[];
  } catch (e) {
    console.warn(
      '[next-pwa-auto] ' + String.fromCodePoint(0x26a0, 0xfe0f) + '  Icon generation failed:',
      (e as Error).message
    );
    console.warn(
      '[next-pwa-auto] ' +
        String.fromCodePoint(0x2139, 0xfe0f) +
        '  Run `npx next-pwa-auto doctor` to diagnose issues'
    );
    return [];
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export type { NextConfigFunction, PWAAutoConfig } from './types';
export default withPWAAuto;
