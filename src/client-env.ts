import { hasNativeManifest } from './manifest/native';
import { NextConfig, ResolvedConfig } from './types';

const PACKAGE_NAME = 'next-pwa-auto';
const DEFAULT_PWA_DIR = '_pwa';

export function shareWithClient(nextConfig: NextConfig, config: ResolvedConfig): NextConfig {
  const env = getClientEnv(config);
  if (Object.keys(env).length === 0) return nextConfig;

  Object.assign(process.env, env);
  return {
    ...nextConfig,
    env: { ...nextConfig.env, ...env },
    transpilePackages: [...new Set([...(nextConfig.transpilePackages ?? []), PACKAGE_NAME])],
  };
}

function getClientEnv(config: ResolvedConfig): Record<string, string> {
  if (config.disable) return { NEXT_PWA_AUTO_DISABLED: '1' };

  const env: Record<string, string> = {};
  if (config.basePath) env.NEXT_PWA_AUTO_BASE_PATH = config.basePath;
  if (config.pwaDir !== DEFAULT_PWA_DIR) env.NEXT_PWA_AUTO_DIR = config.pwaDir;
  if (config.manifest.theme_color) env.NEXT_PWA_AUTO_THEME_COLOR = config.manifest.theme_color;
  if (hasNativeManifest(config.projectRoot)) env.NEXT_PWA_AUTO_NATIVE_MANIFEST = '1';
  return env;
}
