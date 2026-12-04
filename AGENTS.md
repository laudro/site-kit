# AGENTS.md

`@laudrohq/site-kit`: logic and route handlers for restaurant websites on Next.js, built on `@laudrohq/sdk`. Hours, menus, lunch, pages, forms, JSON-LD, sitemap, `llms.txt`, revalidate. No components and no CSS: the site owns the look. It is published to npm from this repo.

## Layout

- `src/index.ts`: the logic for pages (hours, menu, lunch, blocks, SEO, JSON-LD, languages, format).
- `src/server.ts` and `src/server/`: route handlers (forms, form token, revalidate, preview, guest booking). Server only.
- `src/client.ts` and `src/client/`: client hooks (`"use client"`), built apart so the directive stays at the top of `dist/client.js`.
- `src/messages/<code>.json`: the built-in site words, one file per language. `src/messages/index.gen.ts` is made from them by `pnpm messages:build`.
- `test/`: vitest.

`@laudrohq/contracts` (a dev dependency from npm) is bundled into `dist`. `@laudrohq/sdk` stays a runtime dependency and an import.

## Rules

- Logic only: no React components that render a look, no CSS, no colours.
- The site secret stays on the server. Client code never imports `src/server/` or the SDK client.
- A booking request is a request, not a booking. Never word it as confirmed.
- Show only the allergens the API sends.
- Use the location `timezone` for hours and "open now".
- Every language pack has the same keys as `en.json`. A new language: add `src/messages/<code>.json`, then run `pnpm messages:build`.
- Keep the public names. A rename keeps the old name as a deprecated alias.
- zod v4 for every schema. TypeScript strict with `noUncheckedIndexedAccess`. ESM only.
- Write the test first.
- A change a user can see needs a changeset: `pnpm changeset`.

## Check your work

```sh
pnpm install
pnpm verify   # lint, format, typecheck, test, build, tarball check
```

All of it must pass before a pull request is ready.
