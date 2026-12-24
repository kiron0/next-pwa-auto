# Contributing

You need [Bun](https://bun.sh) and Node.js 20.9 or later.

```bash
bun install
bun run build
```

## Check your change

| Command             | What it does                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| `bun run typecheck` | Checks the types                                                                                                |
| `bun run lint`      | Finds common mistakes                                                                                           |
| `bun run format`    | Formats the files with Prettier                                                                                 |
| `bun run test`      | Runs the unit tests                                                                                             |
| `bun run test:e2e`  | Builds both examples with Turbopack and webpack, then checks installing, updating and offline pages in Chromium |

`test:e2e` uses the last build, so run `bun run build` first. The first time, it also needs a browser:

```bash
npx playwright install chromium-headless-shell
```

To test another Next.js 16 version, set `NEXT_VERSION`. To test a published version, set `PACKAGE_SPEC`:

```bash
PACKAGE_SPEC=next-pwa-auto@latest bun run test:e2e
```

## Where things are

| Folder                                     | What is in it                                    |
| ------------------------------------------ | ------------------------------------------------ |
| `src/index.ts`                             | The config wrapper                               |
| `src/sw`                                   | The service worker and the script that starts it |
| `src/icons`, `src/manifest`, `src/offline` | The other generated files                        |
| `src/cli`                                  | `init` and `doctor`                              |
| `examples`                                 | Two small apps, also used by `test:e2e`          |

The website is in a separate repository. If you change an option, update its [usage guide](https://npwa.js.org/usage) too, and add a line to `CHANGELOG.md`.
