<div align="center">

# next-pwa-auto

**Near-zero setup PWA plugin for Next.js 14+**

Turn any Next.js app into a Progressive Web App with minimal setup.

[![npm version](https://img.shields.io/npm/v/next-pwa-auto.svg)](https://www.npmjs.com/package/next-pwa-auto)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue.svg)](https://www.typescriptlang.org/)

</div>

> [!WARNING]
> **next-pwa-auto is no longer maintained.** Version 0.1.3 is the last release and stays on npm, but it will get no fixes or updates. For new projects, use [Serwist](https://serwist.pages.dev/docs/next/getting-started).

---

## Quick Start

```bash
npx next-pwa-auto init
```

```bash
# Dry run: show planned setup changes only
npx next-pwa-auto init --check

# Diagnose and auto-fix common setup issues
npx next-pwa-auto doctor --fix
```

If you prefer manual setup:

```bash
npm install next-pwa-auto
```

```js
// next.config.js
const withPWAAuto = require('next-pwa-auto').default;
module.exports = withPWAAuto()({});
```

---

## Documentation

Detailed guides and all options are in docs:

- Get Started: https://npwa.js.org/get-started
- Usage: https://npwa.js.org/usage
- FAQ: https://npwa.js.org/faq

---

## License

[MIT](LICENSE)
