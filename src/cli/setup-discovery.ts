import * as fs from 'node:fs';
import * as path from 'node:path';

export type RouterType = 'app' | 'pages';

export const NEXT_CONFIG_FILES = [
  'next.config.js',
  'next.config.mjs',
  'next.config.ts',
  'next.config.mts',
];
export const APP_LAYOUT_FILES = ['layout.tsx', 'layout.jsx', 'layout.ts', 'layout.js'];
export const PAGES_APP_FILES = ['_app.tsx', '_app.jsx', '_app.ts', '_app.js'];
export const APP_LAYOUT_PATH_HINT =
  'app/layout.(ts|tsx|js|jsx) (or src/app/layout.(ts|tsx|js|jsx))';
const DEFAULT_PWA_DIR = '_pwa';
const REGISTER_FILE = 'sw-register.js';
export const PWA_ICONS_PATH_PRETTY = 'public/_pwa/icons';

export function findPwaDir(projectRoot: string): string {
  const publicDir = path.join(projectRoot, 'public');
  const hasRegisterFile = (dir: string) => fs.existsSync(path.join(publicDir, dir, REGISTER_FILE));
  if (!fs.existsSync(publicDir) || hasRegisterFile(DEFAULT_PWA_DIR)) {
    return path.join(publicDir, DEFAULT_PWA_DIR);
  }
  const customDir = fs
    .readdirSync(publicDir, { withFileTypes: true })
    .find((entry) => entry.isDirectory() && hasRegisterFile(entry.name));
  return path.join(publicDir, customDir?.name ?? DEFAULT_PWA_DIR);
}

export function findRegisteredWorker(projectRoot: string): string | null {
  const registerPath = path.join(findPwaDir(projectRoot), REGISTER_FILE);
  if (!fs.existsSync(registerPath)) return null;
  const swUrl = fs.readFileSync(registerPath, 'utf-8').match(/swPath: '([^']+)'/)?.[1];
  const segments = swUrl?.split('/').filter(Boolean) ?? [];
  return (
    segments
      .map((_, index) => path.join(projectRoot, 'public', ...segments.slice(index)))
      .find((candidate) => fs.existsSync(candidate)) ?? null
  );
}

export function findNextConfigFile(projectRoot: string): string | null {
  return (
    NEXT_CONFIG_FILES.find((filename) => fs.existsSync(path.join(projectRoot, filename))) || null
  );
}

export function findTopLevelAppLayout(projectRoot: string): string | null {
  const appRoots = [path.join(projectRoot, 'app'), path.join(projectRoot, 'src', 'app')];
  for (const appRoot of appRoots) {
    for (const file of APP_LAYOUT_FILES) {
      const candidate = path.join(appRoot, file);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

export function findTopLevelPagesLayout(projectRoot: string): string | null {
  const pageRoots = [path.join(projectRoot, 'pages'), path.join(projectRoot, 'src', 'pages')];
  for (const pageRoot of pageRoots) {
    for (const file of PAGES_APP_FILES) {
      const candidate = path.join(pageRoot, file);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

export function hasPWAHeadInFile(filePath: string): boolean {
  const content = fs.readFileSync(filePath, 'utf-8');
  return /<PWAHead\s*\/?>/.test(content) || /PWAHead/.test(content);
}

export function hasGeneratedPwaIcons(projectRoot: string): boolean {
  const iconsDir = path.join(findPwaDir(projectRoot), 'icons');
  if (!fs.existsSync(iconsDir)) {
    return false;
  }
  return fs.readdirSync(iconsDir).some((file) => file.endsWith('.png'));
}
