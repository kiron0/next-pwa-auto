# Changelog

## 0.2.0 - 2026-12-25

next-pwa-auto is maintained again. This version makes the service worker work, which it never did in 0.1.3.

### Fixed

- `next build` now writes `public/sw.js`. In 0.1 it was missing with Turbopack, and webpack put it where browsers could not load it.
- `doctor` no longer says the setup is fine when there is no service worker.
- Changes to `manifest` options apply on every build, not only the first one.
- `basePath` works for the service worker, manifest, icons and offline page.
- Function configs work.
- `init` keeps wrapped configs, comments and `'use client'` lines valid.
- Types resolve with every TypeScript `moduleResolution` setting.
- Installing the package no longer brings in dependencies with known security problems. `workbox-webpack-plugin` is gone.

### Added

- Pages are saved for offline use when they are opened through a link, and on the first visit. Turn it off with `cacheOnNavigation: false`.
- Responses marked `private` or `no-store` are never saved.
- Images from `next/image` are saved for offline use.
- Saved pages open offline for 30 days instead of one.
- `workbox.importScripts` adds your own code to the service worker, such as push notifications.
- Static exports with `output: 'export'` work without warnings about headers.
- A manifest in `app/manifest.ts` is used instead of the generated one.
- Clear warnings for unknown options, presets, strategies and missing icons.
- Example apps for both routers, tested in a browser.

### Changed

- Node.js 20.9 or later is required.
- With `disable: true`, `<PWAHead />` adds nothing and removes the old service worker.
- `<PWAHead />` uses `manifest.theme_color` from your config by default.
- `include` limits pages, page data, images and API routes. Scripts, styles and fonts are always saved.
- The `readonly` preset saves files on first use. Before, it only read files that were never there.

### Upgrading

- Move the package from `devDependencies` to `dependencies` if `init` put it there.
- Delete `public/manifest.webmanifest` once, so the new version can make it again.

## 0.1.3 - 2026-03-13

- Fixed loading the package as an ES module.
- Made `init` and `doctor` checks more reliable.

## 0.1.2 - 2026-03-05

- Added `init --check`, `doctor --fix`, and the `preset`, `include`, `exclude` and `icons` options.
- Added the built-in install and update message.

## 0.1.1 - 2026-03-03

- Added guided setup in `init`, with `--skip` and `--force`.
- Added `skipGeneratedIcons` and favicon generation.

## 0.1.0 - 2026-03-02

- First release.
