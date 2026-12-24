import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { enable as enableNavigationPreload } from 'workbox-navigation-preload';
import { PrecacheFallbackPlugin, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import {
  CacheFirst,
  CacheOnly,
  NetworkFirst,
  NetworkOnly,
  StaleWhileRevalidate,
} from 'workbox-strategies';

type RememberEvent = MessageEvent & { waitUntil: (work: Promise<unknown>) => void };

const PAGES_CACHE = 'pages-cache';
const PAGE_REFRESH_INTERVAL = 60 * 60 * 1000;
const HANDLERS = { CacheFirst, CacheOnly, NetworkFirst, NetworkOnly, StaleWhileRevalidate };

interface RuntimeRoute {
  urlPattern: (context: any) => boolean;
  handler: keyof typeof HANDLERS;
  options: {
    cacheName: string;
    plugins?: any[];
    networkTimeoutSeconds?: number;
    expiration?: ConstructorParameters<typeof ExpirationPlugin>[0];
    precacheFallback?: ConstructorParameters<typeof PrecacheFallbackPlugin>[0];
  };
}

export interface RuntimeOptions {
  skipWaiting: boolean;
  clientsClaim: boolean;
  navigationPreload: boolean;
  precache: Array<{ url: string; revision: string | null }>;
  routes: RuntimeRoute[];
}

export function start(options: RuntimeOptions): void {
  if (options.skipWaiting) {
    (self as any).skipWaiting();
  } else {
    self.addEventListener('message', (event) => {
      if (event.data?.type === 'SKIP_WAITING') (self as any).skipWaiting();
    });
  }
  if (options.clientsClaim) clientsClaim();

  precacheAndRoute(options.precache);
  if (options.navigationPreload) enableNavigationPreload();

  for (const { urlPattern, handler, options: routeOptions } of options.routes) {
    const { plugins = [], expiration, precacheFallback, ...strategyOptions } = routeOptions;
    const strategy = new HANDLERS[handler]({
      ...strategyOptions,
      plugins: [
        ...plugins,
        ...(expiration ? [new ExpirationPlugin(expiration)] : []),
        ...(precacheFallback ? [new PrecacheFallbackPlugin(precacheFallback)] : []),
      ],
    });
    registerRoute(urlPattern, strategy, 'GET');
    if (routeOptions.cacheName === PAGES_CACHE) rememberPages(urlPattern, strategy);
  }
}

function rememberPages(
  matchesPage: RuntimeRoute['urlPattern'],
  strategy: InstanceType<(typeof HANDLERS)[keyof typeof HANDLERS]>
): void {
  const uncacheable = new Set<string>();

  const remember = async (event: RememberEvent, href: string) => {
    const url = new URL(href);
    url.hash = '';
    if (url.origin !== location.origin || uncacheable.has(url.href)) return;
    if (!matchesPage({ url, sameOrigin: true, request: { mode: 'navigate' } })) return;
    if (await isStoredRecently(url.href)) return;

    const request = new Request(url.href, {
      credentials: 'same-origin',
      headers: { Accept: 'text/html' },
      redirect: 'manual',
    });
    const [response, finished] = strategy.handleAll({ request, event: event as any });
    const cacheControl = (await response).headers.get('Cache-Control') ?? '';
    await finished;
    if (/\b(?:no-store|private)\b/i.test(cacheControl)) uncacheable.add(url.href);
  };

  self.addEventListener('message', (event) => {
    if (event.data?.type !== 'NEXT_PWA_AUTO_REMEMBER') return;
    const messageEvent = event as RememberEvent;
    const pages: string[] = event.data.pages ?? [];
    messageEvent.waitUntil(Promise.allSettled(pages.map((page) => remember(messageEvent, page))));
  });
}

async function isStoredRecently(url: string): Promise<boolean> {
  const cache = await caches.open(PAGES_CACHE);
  const stored = await cache.match(url, { ignoreVary: true });
  const storedAt = Date.parse(stored?.headers.get('Date') ?? '');
  return Date.now() - storedAt < PAGE_REFRESH_INTERVAL;
}
