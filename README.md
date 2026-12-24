<div align="center">

<img src="https://raw.githubusercontent.com/kiron0/next-pwa-auto/main/.github/images/icon.svg" alt="" width="96" height="96">

# next-pwa-auto

Turn your Next.js site into a **p**rogressive **w**eb **a**pp: people can install it, and the pages they have opened work offline.

[Website](https://npwa.js.org) · [Get started](https://npwa.js.org/get-started) · [All options](https://npwa.js.org/usage) · [npm](https://www.npmjs.com/package/next-pwa-auto)

</div>

## Pages open without a connection

Pages people have opened are saved, including the first one and those they reach through a link. Everything else shows an offline page, and you can design your own.

<img src="https://raw.githubusercontent.com/kiron0/next-pwa-auto/main/.github/images/offline.png" alt="Two screens without a connection: a page opened before still shows its content, and a page not opened before says You're offline" width="800">

## People get your new version

When you deploy, open pages can offer the update. Use the built-in message, or make your own with a hook.

<img src="https://raw.githubusercontent.com/kiron0/next-pwa-auto/main/.github/images/update.png" alt="A recipe site with a message at the bottom that says A new version is available, with Update and Dismiss buttons" width="800">

## And the rest

| Feature             | Details                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| **Manifest**        | Name and description come from your `package.json`. Change any field, or keep your own `app/manifest.ts` |
| **Icons**           | Eight sizes and two for Android, from one image. With no image, it draws your app's initials             |
| **Setup check**     | `doctor` lists what is missing and how to fix it                                                         |
| **Safe by default** | API routes, sign-in pages and private responses are not saved                                            |
| **Your own code**   | Add push notifications or other scripts to the service worker                                            |

Works with the App Router and Pages Router, Turbopack and webpack, `basePath`, and standalone or static export.

## Quick start

You need Next.js 14 or later, React 18 or later, and Node.js 20.9 or later. Run this in your project:

```bash
npx next-pwa-auto init
```

It installs the package, edits your config and layout, builds your app and checks the result. Then start it:

```bash
npx next start
```

Open `http://localhost:3000`, stop the server and reload. The page still opens.

<details>
<summary>Set up by hand</summary>

Install it in `dependencies`, not `devDependencies`, because `next start` loads your config too:

```bash
npm install next-pwa-auto
```

Wrap your config in `next.config.ts`:

```ts
import withPWAAuto from 'next-pwa-auto';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {};

export default withPWAAuto()(nextConfig);
```

Next.js 14 can't read `next.config.ts`. Use `next.config.mjs` and leave out the type. In a CommonJS `next.config.js`, use `const withPWAAuto = require('next-pwa-auto').default;`.

Add `<PWAHead />` to `app/layout.tsx`, or to `pages/_app.tsx` in the Pages Router:

```tsx
import PWAHead from 'next-pwa-auto/head';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <PWAHead />
      </head>
      <body>{children}</body>
    </html>
  );
}
```

Then run `npx next build`.

</details>

Every build makes the files again, so add them to `.gitignore`:

```text
public/_pwa/
public/manifest.webmanifest
public/sw.js
```

## Commands

| Command                          | What it does                         |
| -------------------------------- | ------------------------------------ |
| `npx next-pwa-auto init`         | Set up your project                  |
| `npx next-pwa-auto init --check` | Show the changes without making them |
| `npx next-pwa-auto doctor`       | Find setup problems                  |
| `npx next-pwa-auto doctor --fix` | Fix the ones that are safe to fix    |

## Settings

Pass them to `withPWAAuto()`:

```ts
export default withPWAAuto({
  icon: 'public/icon.png',
  manifest: { name: 'Trail Notes', theme_color: '#166534' },
  exclude: ['/admin/**'],
})(nextConfig);
```

| Setting             | Default                                                             | Purpose                                                                                            |
| ------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `icon`              | Found in `public/`                                                  | Image to make the icons from                                                                       |
| `manifest`          | From `package.json`                                                 | Name, colors and other [manifest fields](https://npwa.js.org/usage#installability-metadata-fields) |
| `exclude`           | `[]`                                                                | Routes that are never saved                                                                        |
| `include`           | `[]`                                                                | Save only these pages, images and API routes                                                       |
| `cacheStrategies`   | [See the guide](https://npwa.js.org/usage#what-is-saved-by-default) | How pages, files, images and API routes are saved                                                  |
| `cacheOnNavigation` | `true`                                                              | Save the first page and pages opened through links                                                 |
| `offline`           | `true`                                                              | Make the offline page                                                                              |
| `disableInDev`      | `true`                                                              | Keep the service worker off in `next dev`                                                          |
| `disable`           | `false`                                                             | Make nothing, and remove the service worker from browsers that have it                             |

The [usage guide](https://npwa.js.org/usage) has the rest. For the update message above, use `<PWAHead enableUpdateUI />`. To make your own:

```tsx
'use client';

import usePWAUpdate from 'next-pwa-auto/hooks';

export function UpdateBanner() {
  const { updateAvailable, update } = usePWAUpdate();

  if (!updateAvailable) return null;

  return <button onClick={update}>Update now</button>;
}
```

## Before you rely on it

- Pages that Next.js renders for each request are marked private, so they are not saved. People see the offline page instead.
- Your site needs HTTPS. `localhost` works without it.
- If your app redirects signed-out visitors, [let the generated files through](https://npwa.js.org/faq#my-app-redirects-signed-out-visitors-what-should-i-change).
- To remove it, deploy once with `disable: true` first. Otherwise people who visited before keep the old service worker.

## Coming from 0.1

Offline pages did not work in 0.1. Move the package to `dependencies`, delete `public/manifest.webmanifest` once, and build again. The [changelog](https://github.com/kiron0/next-pwa-auto/blob/main/CHANGELOG.md) lists every change.

## Links

[Documentation](https://npwa.js.org) · [App Router example](https://github.com/kiron0/next-pwa-auto/tree/main/examples/app-router) · [Pages Router example](https://github.com/kiron0/next-pwa-auto/tree/main/examples/pages-router) · [Report a bug](https://github.com/kiron0/next-pwa-auto/issues) · [Contribute](https://github.com/kiron0/next-pwa-auto/blob/main/CONTRIBUTING.md) · [MIT license](LICENSE)
