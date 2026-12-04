# @laudrohq/site-kit

Logic and route handlers for a restaurant website on Next.js and the Laudro API. It has no components and no CSS: the design is yours.

## Install

```sh
pnpm add @laudrohq/site-kit @laudrohq/sdk
```

The package is public on npmjs.com. No token is needed.

## Entries

| Import                      | What is in it                                                                                                                                                                                                    |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@laudrohq/site-kit`        | Plain functions: hours (`openStatus`, `groupWeekly`, `specialDays`), menus and allergens, lunch, prices (`formatMoney`), languages (`localePath`), booking helpers, JSON-LD, sitemap, robots and `buildLlmsTxt`. |
| `@laudrohq/site-kit/server` | Route handler factories: `createFormHandler`, `createFormTokenHandler`, `createTrackHandler`, `createRevalidateHandler`, `createPreviewHandler`. Imports `server-only`.                                          |
| `@laudrohq/site-kit/client` | Hooks for client components: `useLaudroForm`, `useFormToken`, `usePageView`. `useRbForm` still works but is deprecated.                                                                                          |

## Example

A form route that keeps the site secret on the server:

```ts
// app/api/booking/route.ts
import { createClient } from "@laudrohq/sdk/next";
import { createFormHandler } from "@laudrohq/site-kit/server";

const client = () =>
  process.env.LAUDRO_API_URL && process.env.LAUDRO_SITE_SECRET
    ? createClient({ apiUrl: process.env.LAUDRO_API_URL, secret: process.env.LAUDRO_SITE_SECRET })
    : null;

export const dynamic = "force-dynamic";
export const POST = createFormHandler({ client, kind: "booking" });
```

A data helper in a page:

```ts
import { describeOpenStatus, openStatus } from "@laudrohq/site-kit";

const status = openStatus(hours.locations[0]!);
const text = describeOpenStatus(status, "en", hours.locations[0]!.timezone);
```

## More

- Docs: https://developers.laudro.app/docs/site-starter
- Agent skill and references: https://developers.laudro.app/docs/skill.md, or `laudro init` writes it into a new site.
- The API client: `@laudrohq/sdk`.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](https://github.com/laudro/.github/blob/main/CONTRIBUTING.md). Run `pnpm verify` before you open a pull request, and add a changeset (`pnpm changeset`) for a change users can see. Site words live in `src/messages/<code>.json`; after you add a language, run `pnpm messages:build`.

## License

MIT. See [LICENSE](LICENSE).
