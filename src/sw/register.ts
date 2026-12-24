import { version } from '../../package.json';

export function getSWRegisterScript(
  swPath: string = '/sw.js',
  scope: string = '/',
  startUrl: string | null = null
): string {
  return `
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  var registerServiceWorker = function() {
    navigator.serviceWorker
      .register('${swPath}', { scope: '${scope}' })
      .catch(function(error) {
        if (error.name !== 'SecurityError') throw error;
        return navigator.serviceWorker.register('${swPath}');
      })
      .then(function(registration) {
        try { localStorage.setItem('next-pwa-auto:sw', '${swPath}'); } catch (error) {}
        setInterval(function() {
          registration.update().catch(function() {});
        }, 60 * 60 * 1000);
        registration.addEventListener('updatefound', function() {
          var newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', function() {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                window.dispatchEvent(new CustomEvent('pwa-update-available'));
              }
            });
          }
        });
        window.__PWA_AUTO = {
          registration: registration,
          version: '${version}',
          scope: '${scope}',
          swPath: '${swPath}',
          update: function() {
            return registration.update();
          },
          skipWaiting: function() {
            if (registration.waiting) {
              registration.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
          }
        };${startUrl === null ? '' : getRememberPagesScript(startUrl)}
      })
      .catch(function(error) {
        console.error('[next-pwa-auto] ' + String.fromCodePoint(0x274C) + ' Service Worker registration failed:', error);
      });
  };
  if (document.readyState === 'complete') registerServiceWorker();
  else window.addEventListener('load', registerServiceWorker);
}
`.trim();
}

function getRememberPagesScript(startUrl: string): string {
  return `
        var connection = navigator.connection;
        if (window.__PWA_AUTO_REMEMBERS || (connection && connection.saveData)) return;
        window.__PWA_AUTO_REMEMBERS = true;
        var remember = function(pages, assets) {
          navigator.serviceWorker.ready.then(function(ready) {
            if (!ready.active) return;
            ready.active.postMessage({ type: 'NEXT_PWA_AUTO_REMEMBER', pages: pages });
            if (assets) ready.active.postMessage({ type: 'CACHE_URLS', payload: { urlsToCache: assets } });
          });
        };
        if (!navigator.serviceWorker.controller) {
          var assets = performance.getEntriesByType('resource')
            .map(function(entry) { return entry.name; })
            .filter(function(name) { return name.indexOf('/_next/static/') !== -1; });
          remember([location.href, new URL(${JSON.stringify(startUrl)}, location.href).href], assets);
        }
        var pushState = history.pushState;
        history.pushState = function() {
          var result = pushState.apply(history, arguments);
          remember([location.href]);
          return result;
        };`;
}

export function generateSWRegisterFile(
  swPath: string = '/sw.js',
  scope: string = '/',
  startUrl: string | null = null
): string {
  return `(function() {
  ${getSWRegisterScript(swPath, scope, startUrl)}
})();
`;
}
