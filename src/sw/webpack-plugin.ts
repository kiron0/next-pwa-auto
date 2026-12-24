import * as path from 'path';
import { getPublicDir } from '../config';
import { CacheStrategy, ResolvedConfig, RoutePattern } from '../types';
import { ServiceWorkerPlugin } from './precache';

const DAY_SECONDS = 24 * 60 * 60;

const STRATEGY_MAP: Record<CacheStrategy, string> = {
  cacheFirst: 'CacheFirst',
  networkFirst: 'NetworkFirst',
  staleWhileRevalidate: 'StaleWhileRevalidate',
  networkOnly: 'NetworkOnly',
  cacheOnly: 'CacheOnly',
};

const UNSAFE_URL_PATTERNS = [
  /\/auth\//i,
  /\/callback/i,
  /\/token/i,
  /\/log-?in/i,
  /\/log-?out/i,
  /\/sign-?in/i,
  /\/sign-?out/i,
  /\/sign-?up/i,
  /\/oauth/i,
  /\/sso/i,
  /\/verify/i,
  /\/reset-?password/i,
  /\/forgot-?password/i,
  /\/session/i,
  /\/api\/auth/i,
  /\/_next\/image/i,
];

const PROTECTED_ROUTE_PATTERNS: RoutePattern[] = [
  /\/auth\//i,
  /\/callback/i,
  /\/token/i,
  /\/log-?in/i,
  /\/log-?out/i,
  /\/sign-?in/i,
  /\/sign-?out/i,
  /\/sign-?up/i,
  /\/oauth/i,
  /\/sso/i,
  /\/verify/i,
  /\/reset-?password/i,
  /\/forgot-?password/i,
  /\/session/i,
  /\/api\/auth/i,
];

const PRIVATE_RESPONSE_PLUGIN = {
  cacheWillUpdate: new Function(
    'context',
    `
    var response = context.response;
    var isCacheable = response.status === 200 || response.status === 0;
    var isPrivate = /\\b(?:no-store|private)\\b/i.test(response.headers.get('Cache-Control') || '');
    return Promise.resolve(isCacheable && !isPrivate ? response : null);
  `
  ),
};

export function buildWorkboxOptions(config: ResolvedConfig) {
  const { cacheStrategies, workbox: workboxConfig, swDest, offline } = config;
  const navigationStrategy = cacheStrategies.navigation || 'networkFirst';
  const apiStrategy = cacheStrategies.api || 'networkOnly';
  const runtimeCaching: any[] = [
    {
      urlPattern: createUrlPattern(config, { isNavigation: true }),
      handler: STRATEGY_MAP[navigationStrategy],
      options: {
        cacheName: 'pages-cache',
        plugins: [PRIVATE_RESPONSE_PLUGIN],
        expiration: {
          maxEntries: 50,
          maxAgeSeconds: navigationStrategy === 'networkFirst' ? 30 * DAY_SECONDS : DAY_SECONDS,
        },
        ...getNetworkTimeout(navigationStrategy),
        ...(offline ? { precacheFallback: { fallbackURL: getOfflineUrl(config) } } : {}),
      },
    },
    {
      urlPattern: createUrlPattern(config, { path: /\/_next\/static\/.*/i, isAsset: true }),
      handler: STRATEGY_MAP[cacheStrategies.staticAssets || 'cacheFirst'],
      options: {
        cacheName: 'static-assets-cache',
        expiration: {
          maxEntries: 200,
          maxAgeSeconds: 365 * DAY_SECONDS,
        },
      },
    },
    {
      urlPattern: createUrlPattern(config, { path: /\/_next\/data\/.*/i }),
      handler: 'NetworkFirst',
      options: {
        cacheName: 'next-data-cache',
        plugins: [PRIVATE_RESPONSE_PLUGIN],
        expiration: {
          maxEntries: 50,
          maxAgeSeconds: 30 * DAY_SECONDS,
        },
      },
    },
    {
      urlPattern: createUrlPattern(config, {
        path: /\.(?:jpg|jpeg|gif|png|svg|ico|webp|avif)$|\/_next\/image$/i,
      }),
      handler: STRATEGY_MAP[cacheStrategies.images || 'staleWhileRevalidate'],
      options: {
        cacheName: 'images-cache',
        plugins: [PRIVATE_RESPONSE_PLUGIN],
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 30 * DAY_SECONDS,
        },
      },
    },
    {
      urlPattern: createUrlPattern(config, {
        path: /\.(?:woff|woff2|ttf|otf|eot)$/i,
        isAsset: true,
      }),
      handler: 'CacheFirst',
      options: {
        cacheName: 'fonts-cache',
        expiration: {
          maxEntries: 20,
          maxAgeSeconds: 365 * DAY_SECONDS,
        },
      },
    },
    {
      urlPattern: createUrlPattern(config, { path: /\/api\/.*/i }),
      handler: STRATEGY_MAP[apiStrategy],
      options: {
        cacheName: 'api-cache',
        ...(apiStrategy !== 'networkOnly'
          ? {
              plugins: [PRIVATE_RESPONSE_PLUGIN],
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 5 * 60,
              },
              ...getNetworkTimeout(apiStrategy),
            }
          : {}),
      },
    },
  ];

  const excludePatterns: Array<RegExp | string> = [
    /\.map$/,
    /^manifest.*\.js$/,
    /\.next\/cache\/.*/,
    ...UNSAFE_URL_PATTERNS,
    ...(workboxConfig.exclude || []),
  ];

  const options: any = {
    swDest: swDest,
    skipWaiting: workboxConfig.skipWaiting ?? true,
    clientsClaim: workboxConfig.clientsClaim ?? true,
    maximumFileSizeToCacheInBytes: workboxConfig.maximumFileSizeToCacheInBytes ?? 5 * 1024 * 1024,
    runtimeCaching,
    exclude: excludePatterns,
    navigationPreload: true,
    importScripts: workboxConfig.importScripts,
  };

  if (workboxConfig.additionalManifestEntries) {
    options.additionalManifestEntries = [...workboxConfig.additionalManifestEntries];
  }

  if (offline) {
    if (!options.additionalManifestEntries) {
      options.additionalManifestEntries = [];
    }

    options.additionalManifestEntries.push({
      url: getOfflineUrl(config),
      revision: Date.now().toString(),
    });
  }
  return options;
}

function getOfflineUrl({ basePath, pwaDir }: ResolvedConfig): string {
  return `${basePath}/${pwaDir}/offline.html`;
}

function getNetworkTimeout(strategy: CacheStrategy): { networkTimeoutSeconds?: number } {
  return strategy === 'networkFirst' ? { networkTimeoutSeconds: 3 } : {};
}

interface UrlPatternRule {
  path?: RegExp;
  isNavigation?: boolean;
  isAsset?: boolean;
}

function createUrlPattern(
  { basePath, include, exclude }: ResolvedConfig,
  { path: rulePath, isNavigation = false, isAsset = false }: UrlPatternRule
): (context: { url: URL | string; sameOrigin?: boolean; request?: { mode?: string } }) => boolean {
  const body = `
    var pathname = new URL(String(context.url), 'http://localhost').pathname;
    var matches = function (patterns) {
      return patterns.some(function (pattern) { return pattern.test(pathname); });
    };
    ${basePath ? getBasePathSource(basePath) : ''}
    ${isNavigation ? "if (!context.request || context.request.mode !== 'navigate') return false;" : ''}
    ${rulePath ? `if (!matches(${toSource([rulePath])})) return false;` : ''}
    if (matches(${toSource(PROTECTED_ROUTE_PATTERNS)})) return false;
    if (matches(${toSource(exclude)})) return false;
    return ${isAsset || include.length === 0} || matches(${toSource(include)});
  `;
  return new Function('context', body) as ReturnType<typeof createUrlPattern>;
}

function getBasePathSource(basePath: string): string {
  const prefix = JSON.stringify(`${basePath}/`);
  return `
    if ((pathname + '/').indexOf(${prefix}) === 0) pathname = pathname.slice(${basePath.length}) || '/';
    else if (context.sameOrigin !== false) return false;
  `;
}

function toSource(patterns: RoutePattern[]): string {
  const sources = patterns.map((pattern) => {
    const { source, flags } = toRouteRegExp(pattern);
    return String(new RegExp(source, flags.replace(/[gy]/g, '')));
  });
  return `[${sources.join(', ')}]`;
}

function toRouteRegExp(pattern: RoutePattern): RegExp {
  if (pattern instanceof RegExp) {
    return pattern;
  }

  const regexLiteral = parseRegexLiteral(pattern);
  if (regexLiteral) {
    return regexLiteral;
  }

  if (isRegexPattern(pattern)) {
    try {
      return new RegExp(pattern);
    } catch {
      return globToRegExp(pattern);
    }
  }
  return globToRegExp(pattern);
}

function isRegexPattern(pattern: string): boolean {
  return pattern.startsWith('^') || pattern.endsWith('$');
}

function globToRegExp(pattern: string): RegExp {
  const value = pattern.trim();
  if (!value) {
    return /^$/;
  }

  let source = '';
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];
    if (char === '*') {
      if (value[i + 1] === '*') {
        source += '.*';
        i += 1;
      } else {
        source += '[^/]*';
      }
      continue;
    }
    if (char === '?') {
      source += '[^/]';
      continue;
    }
    source += escapeRegExpChar(char);
  }
  return new RegExp(`^${source}$`);
}

function parseRegexLiteral(pattern: string): RegExp | null {
  if (!pattern.startsWith('/') || pattern.length < 2) {
    return null;
  }
  const lastSlash = pattern.lastIndexOf('/');
  if (lastSlash <= 0) {
    return null;
  }

  const source = pattern.slice(1, lastSlash);
  const flags = pattern.slice(lastSlash + 1);
  if (!source) {
    return null;
  }

  if (!/^[a-z]*$/i.test(flags)) {
    return null;
  }

  try {
    return new RegExp(source, flags);
  } catch {
    return null;
  }
}

function escapeRegExpChar(char: string): string {
  return /[\\^$.*+?()[\]{}|]/.test(char) ? `\\${char}` : char;
}

export function isServiceWorkerEnabled(config: ResolvedConfig): boolean {
  const isDev = process.env.NODE_ENV !== 'production';
  return !isDev || !config.disableInDev || process.env.NEXT_PWA === '1';
}

export function getServiceWorkerPath(config: ResolvedConfig): string {
  return path.join(getPublicDir(config.projectRoot), config.swDest);
}

export function createSWWebpackPlugin(config: ResolvedConfig) {
  if (!isServiceWorkerEnabled(config)) {
    return null;
  }

  return new ServiceWorkerPlugin(getServiceWorkerPath(config), buildWorkboxOptions(config), config);
}
