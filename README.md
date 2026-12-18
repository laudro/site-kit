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

`createFormHandler` passes a refusal of the API on to the browser as the API's problem with the same status (400, 409 `form_expired`, 422, 429). It answers 201 only when the API stored the form.

`createFormTokenHandler` signs the form token with `@laudrohq/sdk` 0.12.0 or later (token version 2), so a form opened before a site secret rotation still arrives during the 24-hour overlap. When the API answers 409 `form_expired`, `useLaudroForm` and `useInstantReservation` get one fresh token and send once more (the reservation with the same idempotency key). If that is refused too, they show a "please reload the page" message (`dictionary(lang).form.expired`).

A data helper in a page:

```ts
import { describeOpenStatus, openStatus } from "@laudrohq/site-kit";

const status = openStatus(hours.locations[0]!);
const text = describeOpenStatus(status, "en", hours.locations[0]!.timezone);
```

## Instant reservations

When `site.reservations.instant` (or a location's `reservations.instant`) is true and the party fits `max_party`, a guest can book at once. Check it with `instantFor(siteOrLocation, partySize)`. Otherwise keep the booking request form, which is a request and never a booking.

```ts
// app/api/reservation/route.ts and app/api/reservation-availability/route.ts
export const POST = createReservationHandler({ client });
export const GET = createReservationAvailabilityHandler({ client });
```

In a client component, `useInstantReservation({ action, tokenUrl, lang, timezone, build })` keeps one idempotency key for the form, so a retry never books twice. It keeps the guest's input when a time is taken and lists `alternatives` (formatted in the restaurant `timezone` and the guest language). When `fallback` is `"request"` (instant booking is off or the party is too large), show the request form. An unknown outcome is replayed once with the same key; if it stays unknown, `status` is `"retry"`. The email is required. Nothing is held while the guest types. Words: `reservationWords(lang)`.

## More

- Docs: https://developers.laudro.app/docs/site-starter
- Agent skill and references: https://developers.laudro.app/docs/skill.md, or `laudro init` writes it into a new site.
- The API client: `@laudrohq/sdk`.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](https://github.com/laudro/.github/blob/main/CONTRIBUTING.md). Run `pnpm verify` before you open a pull request, and add a changeset (`pnpm changeset`) for a change users can see. Site words live in `src/messages/<code>.json`; after you add a language, run `pnpm messages:build`.

## License

MIT. See [LICENSE](LICENSE).
