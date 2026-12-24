import * as fs from 'fs';
import * as path from 'path';
import runtime from 'virtual:service-worker-runtime';

export interface PrecacheEntry {
  url: string;
  revision: string | null;
}

export function writeServiceWorker(
  swDest: string,
  options: Record<string, any>,
  files: PrecacheEntry[] = []
): void {
  const importScripts: string[] = options.importScripts ?? [];
  const { skipWaiting, clientsClaim, navigationPreload, runtimeCaching } = options;
  const settings = {
    skipWaiting,
    clientsClaim,
    navigationPreload,
    precache: [...files, ...(options.additionalManifestEntries ?? [])],
    routes: runtimeCaching,
  };
  fs.mkdirSync(path.dirname(swDest), { recursive: true });
  fs.writeFileSync(
    swDest,
    `${importScripts.map((url) => `importScripts(${JSON.stringify(url)});\n`).join('')}${runtime.trim()}\nnextPwaAuto.start(${toSource(settings)});\n`,
    'utf-8'
  );
}

function toSource(value: unknown): string {
  if (typeof value === 'function') return `(${value.toString()})`;
  if (value instanceof RegExp) return String(value);
  if (Array.isArray(value)) return `[${value.map(toSource).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .map(([key, item]) => `${JSON.stringify(key)}:${toSource(item)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}
