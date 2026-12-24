import { ResolvedConfig } from '../types';
import { writeServiceWorker } from './output';
import { buildWorkboxOptions, getServiceWorkerPath } from './webpack-plugin';

export function generateServiceWorker(config: ResolvedConfig): string {
  const isDev = process.env.NODE_ENV === 'development';
  const options = buildWorkboxOptions({
    ...config,
    cacheStrategies: {
      ...config.cacheStrategies,
      ...(isDev ? { staticAssets: 'networkFirst' as const } : {}),
    },
  });
  const swDest = getServiceWorkerPath(config);
  writeServiceWorker(swDest, options);
  return swDest;
}
