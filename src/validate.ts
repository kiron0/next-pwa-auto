import * as fs from 'fs';
import * as path from 'path';
import { CACHE_PRESET_NAMES } from './config';
import { CACHE_STRATEGIES, PWAAutoConfig } from './types';

const OPTIONS: Record<keyof PWAAutoConfig, true> = {
  disable: true,
  offline: true,
  icon: true,
  icons: true,
  skipGeneratedIcons: true,
  manifest: true,
  workbox: true,
  cacheStrategies: true,
  cacheOnNavigation: true,
  preset: true,
  include: true,
  exclude: true,
  pwaDir: true,
  disableInDev: true,
  swDest: true,
  scope: true,
};

const WORKBOX_OPTIONS: Record<keyof NonNullable<PWAAutoConfig['workbox']>, true> = {
  maximumFileSizeToCacheInBytes: true,
  additionalManifestEntries: true,
  skipWaiting: true,
  clientsClaim: true,
  exclude: true,
  importScripts: true,
};

const CACHE_TARGETS: Record<keyof NonNullable<PWAAutoConfig['cacheStrategies']>, true> = {
  navigation: true,
  staticAssets: true,
  images: true,
  api: true,
};

export function getConfigWarnings(config: PWAAutoConfig, projectRoot: string): string[] {
  const warnings = [
    ...getUnknownKeys(config, OPTIONS, ''),
    ...getUnknownKeys(config.workbox, WORKBOX_OPTIONS, 'workbox.'),
    ...getUnknownKeys(config.cacheStrategies, CACHE_TARGETS, 'cacheStrategies.'),
  ];

  if (config.preset && !CACHE_PRESET_NAMES.includes(config.preset)) {
    warnings.push(
      `Unknown preset "${config.preset}". Using "default". Choose from: ${CACHE_PRESET_NAMES.join(', ')}.`
    );
  }

  for (const [target, strategy] of Object.entries(config.cacheStrategies ?? {})) {
    if (strategy && !CACHE_STRATEGIES.includes(strategy)) {
      warnings.push(
        `Unknown strategy "${strategy}" in cacheStrategies.${target}. Using the default. Choose from: ${CACHE_STRATEGIES.join(', ')}.`
      );
    }
  }

  if (config.icon && !fs.existsSync(path.resolve(projectRoot, config.icon))) {
    warnings.push(
      `Icon not found: ${config.icon}. Paths start at the project root, for example "public/icon.png".`
    );
  }

  return warnings;
}

function getUnknownKeys(
  value: object | undefined,
  known: Record<string, true>,
  prefix: string
): string[] {
  return Object.keys(value ?? {})
    .filter((key) => !Object.prototype.hasOwnProperty.call(known, key))
    .map(
      (key) =>
        `Unknown option "${prefix}${key}" was ignored. Known options: ${Object.keys(known).join(', ')}.`
    );
}
