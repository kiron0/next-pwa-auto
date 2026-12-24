import { createHash } from 'node:crypto';
import * as fs from 'fs';
import * as path from 'path';
import { getPublicDir } from '../config';
import { WebAppManifest } from '../types';

const GENERATED_KEY = 'generated_by';
const OUTPUT_FILE = 'manifest.webmanifest';
const MANIFEST_FILES = ['manifest.json', OUTPUT_FILE];

export function writeManifest(manifest: WebAppManifest, projectRoot: string): string {
  const publicDir = getPublicDir(projectRoot);
  const outputPath = path.join(publicDir, OUTPUT_FILE);
  const finalManifest = { ...manifest, ...readUserManifest(publicDir) };

  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(
    outputPath,
    JSON.stringify({ ...finalManifest, [GENERATED_KEY]: getSignature(finalManifest) }, null, 2),
    'utf-8'
  );

  return outputPath;
}

export function removeGeneratedManifest(projectRoot: string): void {
  const outputPath = path.join(getPublicDir(projectRoot), OUTPUT_FILE);
  if (isGeneratedManifest(outputPath)) fs.rmSync(outputPath);
}

export function isGeneratedManifest(manifestPath: string): boolean {
  try {
    const { [GENERATED_KEY]: signature, ...content } = JSON.parse(
      fs.readFileSync(manifestPath, 'utf-8')
    );
    return signature === getSignature(content);
  } catch {
    return false;
  }
}

function readUserManifest(publicDir: string): Record<string, any> | null {
  for (const filename of MANIFEST_FILES) {
    try {
      const { [GENERATED_KEY]: signature, ...content } = JSON.parse(
        fs.readFileSync(path.join(publicDir, filename), 'utf-8')
      );
      if (signature !== getSignature(content)) return content;
    } catch {
      continue;
    }
  }
  return null;
}

function getSignature(content: Record<string, any>): string {
  const hash = createHash('sha256').update(JSON.stringify(content)).digest('hex');
  return `next-pwa-auto:${hash.slice(0, 16)}`;
}
