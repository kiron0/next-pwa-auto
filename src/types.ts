export type RoutePattern = string | RegExp;

export type CachePreset = 'default' | 'static' | 'api-first' | 'readonly' | 'offline-first';

export const CACHE_STRATEGIES = [
  'cacheFirst',
  'networkFirst',
  'staleWhileRevalidate',
  'networkOnly',
  'cacheOnly',
] as const;

export type CacheStrategy = (typeof CACHE_STRATEGIES)[number];

export interface IconThemeVariantConfig {
  name: string;
  themeColor: string;
}

export interface IconPipelineConfig {
  maskable?: boolean;
  sizes?: number[];
  themeVariants?: IconThemeVariantConfig[];
}

export interface ResolvedIconPipelineConfig {
  maskable: boolean;
  sizes: number[];
  themeVariants: IconThemeVariantConfig[];
}

export interface PWAAutoConfig {
  disable?: boolean;
  offline?: boolean;
  icon?: string;
  icons?: IconPipelineConfig;
  skipGeneratedIcons?: boolean;
  manifest?: Partial<WebAppManifest>;
  workbox?: WorkboxConfig;
  cacheStrategies?: CacheStrategyConfig;
  cacheOnNavigation?: boolean;
  preset?: CachePreset;
  include?: RoutePattern[];
  exclude?: RoutePattern[];
  pwaDir?: string;
  disableInDev?: boolean;
  swDest?: string;
  scope?: string;
}

export interface ResolvedConfig {
  disable: boolean;
  offline: boolean;
  icon: string | null;
  icons: ResolvedIconPipelineConfig;
  skipGeneratedIcons: boolean;
  manifest: Partial<WebAppManifest>;
  workbox: WorkboxConfig;
  cacheStrategies: CacheStrategyConfig;
  cacheOnNavigation: boolean;
  preset: CachePreset;
  include: RoutePattern[];
  exclude: RoutePattern[];
  pwaDir: string;
  disableInDev: boolean;
  swDest: string;
  scope: string;
  basePath: string;
  trailingSlash: boolean;
  projectRoot: string;
  routerType: 'app' | 'pages';
  packageInfo: PackageInfo;
}

export interface PackageInfo {
  name: string;
  description: string;
  version: string;
  keywords: string[];
}

export interface WebAppManifest {
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  display: 'standalone' | 'fullscreen' | 'minimal-ui' | 'browser';
  background_color: string;
  theme_color: string;
  orientation?: 'any' | 'natural' | 'landscape' | 'portrait';
  icons: ManifestIcon[];
  scope?: string;
  lang?: string;
  dir?: 'ltr' | 'rtl' | 'auto';
  categories?: string[];
  screenshots?: ManifestScreenshot[];
  shortcuts?: ManifestShortcut[];
  id?: string;
}

export interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: 'any' | 'maskable' | 'monochrome';
}

export interface ManifestScreenshot {
  src: string;
  sizes: string;
  type: string;
  label?: string;
}

export interface ManifestShortcut {
  name: string;
  short_name?: string;
  description?: string;
  url: string;
  icons?: ManifestIcon[];
}

export interface WorkboxConfig {
  maximumFileSizeToCacheInBytes?: number;
  additionalManifestEntries?: Array<{
    url: string;
    revision: string | null;
  }>;
  skipWaiting?: boolean;
  clientsClaim?: boolean;
  exclude?: Array<RegExp | string>;
  importScripts?: string[];
}

export interface CacheStrategyConfig {
  navigation?: CacheStrategy;
  staticAssets?: CacheStrategy;
  images?: CacheStrategy;
  api?: CacheStrategy;
}
export interface NextConfig {
  webpack?: any;
  turbopack?: any;
  [key: string]: any;
}

export type NextConfigFunction = (
  phase: string,
  context: unknown
) => NextConfig | Promise<NextConfig>;

export interface ConfigWrapper {
  (nextConfig: NextConfigFunction): NextConfigFunction;
  (nextConfig?: NextConfig): NextConfig;
}
