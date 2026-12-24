import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import * as fs from 'node:fs/promises';
import { createServer } from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NEXT_CLI = 'node_modules/next/dist/bin/next';
const NEXT_VERSION = process.env.NEXT_VERSION ?? 'latest';
const PACKAGE_SPEC = process.env.PACKAGE_SPEC;
const CASES = [
  { example: 'app-router', bundler: 'turbopack' },
  { example: 'app-router', bundler: 'webpack' },
  { example: 'pages-router', bundler: 'turbopack' },
  { example: 'pages-router', bundler: 'webpack' },
];

const run = promisify(execFile);

function pack(destination) {
  if (PACKAGE_SPEC) return PACKAGE_SPEC;
  const args = ['pack', '--json', '--ignore-scripts', '--pack-destination', destination];
  const output = JSON.parse(execFileSync('npm', args, { cwd: ROOT, encoding: 'utf-8' }));
  const [{ filename }] = Array.isArray(output) ? output : Object.values(output);
  return path.join(destination, filename);
}

async function getFreePort() {
  const server = createServer().listen(0);
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

async function prepare(workspace, packageSpec) {
  const base = path.join(workspace, 'base');
  await fs.cp(path.join(ROOT, 'examples', 'app-router'), base, {
    recursive: true,
    filter: (source) => !/node_modules|\.next/.test(path.relative(ROOT, source)),
  });
  await run('npm', ['install', '--no-audit', '--no-fund', `next@${NEXT_VERSION}`, packageSpec], {
    cwd: base,
  });
  return path.join(base, 'node_modules');
}

async function build({ example, bundler }, workspace, nodeModules) {
  const directory = path.join(workspace, `${example}-${bundler}`);
  await fs.cp(path.join(ROOT, 'examples', example), directory, {
    recursive: true,
    filter: (source) => !/node_modules|\.next/.test(path.relative(ROOT, source)),
  });
  await fs.cp(nodeModules, path.join(directory, 'node_modules'), {
    recursive: true,
    verbatimSymlinks: true,
    mode: fs.constants.COPYFILE_FICLONE,
  });
  await run(process.execPath, [NEXT_CLI, 'build', `--${bundler}`], {
    cwd: directory,
    env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' },
  });
  return directory;
}

async function serve(directory) {
  const port = await getFreePort();
  const server = spawn(process.execPath, [NEXT_CLI, 'start', '-p', String(port)], {
    cwd: directory,
    stdio: 'ignore',
  });
  const origin = `http://localhost:${port}`;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      await fetch(origin);
      return { origin, stop: () => stop(server) };
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  await stop(server);
  throw new Error('next start did not answer');
}

async function stop(server) {
  if (server.exitCode !== null) return;
  server.kill('SIGTERM');
  await once(server, 'exit');
}

function isStored(page, url) {
  return page.waitForFunction(
    async (href) => Boolean(await caches.match(href, { ignoreVary: true })),
    url
  );
}

async function verify(directory, browser) {
  const server = await serve(directory);
  const context = await browser.newContext();
  const page = await context.newPage();
  const failures = [];
  page.on('pageerror', (error) => failures.push(String(error)));
  page.on('response', (response) => {
    if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`);
  });
  const heading = () => page.locator('h1').innerText();

  try {
    await page.goto(server.origin);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    const session = await context.newCDPSession(page);
    const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
    assert.deepEqual(installabilityErrors, [], 'the app can be installed');

    await isStored(page, `${server.origin}/`);
    await page.getByRole('link').click();
    await page.waitForURL('**/guide');
    await isStored(page, `${server.origin}/guide`);
    assert.deepEqual(failures, [], 'nothing fails to load');

    const workerPath = path.join(directory, 'public', 'sw.js');
    await fs.appendFile(workerPath, 'self.nextVersion = true;\n');
    await page.evaluate(() => window.__PWA_AUTO.update());
    const reload = page.waitForEvent('load');
    await page.getByRole('button', { name: /^Update/ }).click();
    await reload;
    await page.waitForFunction(
      async () => !(await navigator.serviceWorker.getRegistration()).waiting
    );

    await server.stop();
    await page.goto(server.origin);
    assert.notEqual(await heading(), "You're offline", 'the first page opens offline');
    await page.goto(`${server.origin}/guide`);
    assert.equal(await heading(), 'Guide', 'a page opened through a link opens offline');
    await page.goto(`${server.origin}/not-visited`);
    assert.equal(await heading(), "You're offline", 'other pages show the offline page');
  } finally {
    await server.stop();
    await context.close();
  }
}

const workspace = await fs.mkdtemp(path.join(os.tmpdir(), 'next-pwa-auto-e2e-'));
const browser = await chromium.launch();
try {
  const nodeModules = await prepare(workspace, pack(workspace));
  const results = await Promise.allSettled(
    CASES.map(async (testCase) => {
      await verify(await build(testCase, workspace, nodeModules), browser);
    })
  );
  results.forEach(({ status, reason }, index) => {
    const { example, bundler } = CASES[index];
    console.log(`${status === 'fulfilled' ? 'pass' : 'FAIL'}  ${example}, ${bundler}`);
    if (reason) console.error(reason.stdout ?? '', reason.stderr ?? '', reason);
  });
  if (results.some(({ status }) => status === 'rejected')) process.exitCode = 1;
} finally {
  await browser.close();
  await fs.rm(workspace, { recursive: true, force: true });
}
