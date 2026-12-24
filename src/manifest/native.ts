import * as fs from 'fs';
import * as path from 'path';

const APP_DIRS = ['app', path.join('src', 'app')];
const NATIVE_MANIFEST_FILES = ['ts', 'js', 'json', 'webmanifest'].map((ext) => `manifest.${ext}`);

export function findNativeManifest(projectRoot: string): string | null {
  const candidates = APP_DIRS.flatMap((dir) =>
    NATIVE_MANIFEST_FILES.map((file) => path.join(dir, file))
  );
  return candidates.find((file) => fs.existsSync(path.join(projectRoot, file))) ?? null;
}

export function hasNativeManifest(projectRoot: string): boolean {
  return findNativeManifest(projectRoot) !== null;
}
