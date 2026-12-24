import { createHash } from 'node:crypto';
import { ResolvedConfig } from '../types';
import { PrecacheEntry, writeServiceWorker } from './output';

const PLUGIN_NAME = 'NextPWAAutoServiceWorker';
const BROWSER_FILES = /^static\//;
const HASHED_NAME = /[.-][\da-f]{16,}\.[^/]+$/i;

interface WebpackAsset {
  name: string;
  info: { immutable?: boolean };
  source: { size: () => number; buffer: () => Buffer };
}

export class ServiceWorkerPlugin {
  constructor(
    readonly swDest: string,
    private readonly options: Record<string, any>,
    private readonly config: ResolvedConfig
  ) {}

  apply(compiler: any): void {
    compiler.hooks.thisCompilation.tap(PLUGIN_NAME, (compilation: any) => {
      const stage = compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT;
      compilation.hooks.processAssets.tap({ name: PLUGIN_NAME, stage }, () => {
        const files = this.getPrecacheEntries(
          compilation.getAssets(),
          compilation.outputOptions.publicPath
        );
        reportServiceWorker(this.config, () =>
          writeServiceWorker(this.swDest, this.options, files)
        );
      });
    });
  }

  getPrecacheEntries(assets: WebpackAsset[], publicPath: unknown): PrecacheEntry[] {
    const prefix =
      typeof publicPath === 'string' && publicPath !== 'auto'
        ? publicPath
        : `${this.config.basePath}/_next/`;

    return assets
      .filter(({ name, source }) => {
        if (!BROWSER_FILES.test(name) || this.isExcluded(name)) return false;
        return source.size() <= this.options.maximumFileSizeToCacheInBytes;
      })
      .map(({ name, info, source }) => ({
        url: prefix + name.split('/').map(encodeURIComponent).join('/'),
        revision:
          info.immutable || HASHED_NAME.test(name)
            ? null
            : createHash('sha256').update(source.buffer()).digest('hex').slice(0, 32),
      }));
  }

  private isExcluded(name: string): boolean {
    return this.options.exclude.some((pattern: RegExp | string) =>
      typeof pattern === 'string'
        ? name.startsWith(pattern)
        : new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, '')).test(name)
    );
  }
}

export function reportServiceWorker(config: ResolvedConfig, write: () => void): void {
  try {
    write();
    console.log('[next-pwa-auto] ' + String.fromCodePoint(0x2705) + ` Generated ${config.swDest}`);
  } catch (error) {
    console.error(
      '[next-pwa-auto] ' +
        String.fromCodePoint(0x274c) +
        ` Could not generate ${config.swDest}. The app will not work offline:`,
      (error as Error).message
    );
  }
}
