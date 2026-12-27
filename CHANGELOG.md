# @laudrohq/site-kit

## 0.14.1

### Patch Changes

- A guest who gives only an e-mail can send a booking request again (laudro/site-kit#5). `bookingPayload` and `bookingRequestPayload` no longer send `phone: ""`: a missing or blank phone, e-mail or note sends no key, as the API expects (a phone, an e-mail or both; `""` is refused). `contactPayload` does the same for the optional phone. Values are trimmed.

## 0.14.0

### Minor Changes

- 7286613: Forms no longer fail silently after a site secret rotation. The form token is signed with `@laudrohq/sdk` 0.12.0 (token version 2), so a form opened before the rotation still arrives. When the API answers 409 `form_expired`, `useLaudroForm` and `useInstantReservation` get one fresh token and send once more (the reservation with the same idempotency key); if that is refused too, they ask the guest to reload the page (new text `form.expired` in en, et and fi). `createFormHandler` passes every API refusal (400, 409, 422, 429) on to the browser with its status, never as 201.

## 0.13.0

### Minor Changes

- Instant reservations: `instantFor`, `formatAlternatives`, `reservationWords`, `createReservationSession`, the route handlers `createReservationHandler` and `createReservationAvailabilityHandler`, and the hook `useInstantReservation`. Needs `@laudrohq/sdk` 0.11.0 and `@laudrohq/contracts` 0.5.0.

## 0.12.3

### Patch Changes

- First release from the laudro/site-kit repo. No code change.

## 0.12.2

### Patch Changes

- Build against @laudrohq/contracts; no API change.
- Updated dependencies
  - @laudrohq/sdk@0.10.2

## 0.12.1

### Patch Changes

- `EventRequestCreate`: an event request needs a phone or an email (at least one), like a booking. The message is optional.
- Updated dependencies
  - @laudrohq/sdk@0.10.1

## 0.12.0

### Minor Changes

- Guest booking manage link. The sdk gets `guestBooking`, `cancelGuestBooking` and `changeGuestBooking`, which take the token from the link in the guest message. Booking results carry the new lifecycle fields. The site-kit gets `loadGuestBooking` for the manage page and `createGuestBookingHandler` for its cancel and change form.

### Patch Changes

- Updated dependencies
  - @laudrohq/sdk@0.10.0

## 0.11.0

### Minor Changes

- Finnish (`fi`) site words are built in. A site with `fi` in its languages gets Finnish UI words with no `src/messages/fi.json`.

## 0.10.2

### Patch Changes

- The built-in site words have a new source file. No word changed.

## 0.10.1

### Patch Changes

- Language packs now load from a generated list, so a new built-in language needs no code change. No change for sites.

## 0.10.0

### Minor Changes

- Any site language.

  - site-kit: breaking. `SITE_LANGS` and `DEFAULT_SITE_LANG` are removed. A site takes its languages from `GET /v1/site` (`default_lang`, `languages`): the default language is at `/`, every other language under `/<code>/`. New `messages(lang, overrides)` reads the hand-checked language packs (`en`, `et`); a site's own `src/messages/<lang>.json` changes single words, and a language with no pack falls back to English. Allergen names come from the pack. `sitemap.xml` and `hreflang` list every language, with `x-default` on the default language.
  - sdk: `Lang` is now any BCP 47 code (`en`, `et`, `fi`, `pt-BR`), not `"et" | "en"`. The site object has `default_lang` and `languages`. A read without `lang` answers in the restaurant's default language.

### Patch Changes

- Updated dependencies
  - @laudrohq/sdk@0.9.0

## 0.9.1

### Patch Changes

- The phone field descriptions say that the API checks the number (libphonenumber, default region EE) and answers 422 `invalid_phone`. The SDK README and docs comments name the real API host https://api.laudro.app/v1.
- Updated dependencies
  - @laudrohq/sdk@0.8.1

## 0.9.0

### Minor Changes

- 2b6a814: `createFormHandler` now copies the API's `laudro-debug` header onto its own response (still 201, same body), so a developer sees why a demo site dropped a form. New `hasLunchFrom(lunch, today)` tells whether a lunch week has an offer on or after a date. The "sold out" label (`soldOut`) already exists in both languages.
- 407b13d: A form 422 now has plain field messages ("Required", "Must be at least 1") instead of zod's texts. `detail` names every invalid field. A size error carries `minimum` or `maximum`.

### Patch Changes

- b7d2f49: `bookingDayCount` docs now say that `days` counts today.
- 27109f7: `booking.times` and the `/api/booking-times` handler take `lang`, so the special-day note comes in the page language.
- 41fb172: A 429 with a `Retry-After` longer than 5 s is returned at once instead of retried. `LaudroApiError` has `retryAfter` (seconds), and `createFormHandler` passes `Retry-After` on and logs a `[laudro] rate limited` line.
- c950318: A form post without the form token `t` now says where to get one: "Form token missing. Get one from /api/form-token and wait a few seconds before you send."
- 5b061e0: `buildLlmsTxt` takes `formatPhone` to write the phone like the pages do, and marks sold-out menu and lunch dishes.
- 27109f7: A phone number that is too short now gives the field error code `invalid_phone` ("Enter a valid phone number") from the site form route, and the form shows a phone text for it.
- 08fbcec: The 415 answer of `createFormHandler` now has a `detail` that says to send JSON with `Content-Type: application/json` and links to the docs.
- 7a9fca3: The log line for a dropped form now gives the rule when the reason is `form_token_too_fast`: wait at least 4 s after `/api/form-token`.
- ab416af: On a demo site, when the API drops a form, the 201 body of `createFormHandler` now also has `dropped` with the reason: `{ id, status, dropped }`. Without the `laudro-debug` header the body does not change.
- 711e104: `soldOutUntilLabel` says when an item is back: ` until 16 November` (en), ` (tagasi 16. november)` (et).
- Updated dependencies [27109f7]
- Updated dependencies [41fb172]
- Updated dependencies [c950318]
- Updated dependencies [1c63521]
  - @laudrohq/sdk@0.8.0

## 0.8.0

### Minor Changes

- 2fea24c: `lunchEmpty` takes `{ week: true }` for a "no lunch this week" message. `bookingDays` takes the restaurant's local time and closes today once the last booking interval has ended.

### Patch Changes

- Updated dependencies [2fea24c]
  - @laudrohq/sdk@0.7.0

## 0.7.0

### Minor Changes

- 3db9a94: Add `isoWeek` and `addIsoWeeks` helpers for the lunch week.

## 0.6.0

### Minor Changes

- 9480dc0: - SDK: `booking.times({ date, location_id?, party_size? })` returns the start times the booking request accepts on a day.
  - site-kit: `createBookingTimesHandler` for a site route, closed days in `bookingDays`, `bookingSummary`, `formatShortDate`, `createRepeatGuard` and a lazy form token (`warmToken`).
  - site-kit: a client-side check failure now has the type `<api>/problems/validation`, and the field codes `closed`, `outside_hours`, `past`, `too_far`, `too_soon`, `out_of_range` and `invalid_date` get et and en texts. `focusFirst` focuses a radio group.
  - site-kit: `packagePriceLabel` returns the price without a leading dash. JSON-LD `@id` and the canonical URL use the site root, so both languages name one restaurant.
  - SDK: `hours()` responses carry `lang_fallback`. With `lang: "en"`, a special day's note is the English text when there is one.

### Patch Changes

- Updated dependencies [9480dc0]
  - @laudrohq/sdk@0.6.0

## 0.5.0

### Minor Changes

- c2e29be: - New Laudro names for the site-kit exports; the old Rb names stay as deprecated aliases.
  - The SDK client takes an `onResponse` option, and the site kit uses it and `LaudroApiError`.
  - New message keys `invalidEmail` and `sendAnotherMessage` for the forms.
  - Closed-day notes show on the opening hours.
  - Demo sites show a warning when the demo content is dropped.

### Patch Changes

- Updated dependencies [c2e29be]
  - @laudrohq/sdk@0.5.0

## 0.4.0

### Minor Changes

- 5a68c3a: Lunch items have `sold_out`.

### Patch Changes

- Updated dependencies [5a68c3a]
  - @laudrohq/sdk@0.4.0

## 0.3.0

### Minor Changes

- 7e87b03: BREAKING (0.x): the React components and `styles.css` are removed. Copy them from the site starter (`src/components`) if you used them.

  The logic they had is now exported as plain functions from `@laudrohq/site-kit`: `allergens`, `menu`, `hours`, `lunch`, `events`, `blocks`, `contact`, `forms`, `booking`, `event-request`, `track` and `tabs`.

  `@laudrohq/site-kit/client` now has only hooks (`useFormToken`, `useRbForm`, `usePageView`) and `sendTrack`. The `react-dom` peer dependency is gone.

## 0.2.0

### Minor Changes

- b8da766: Breaking: CSS classes renamed `rb-*` -> `laudro-*`, CSS variables `--rb-*` -> `--laudro-*`. Sites that override these must rename their selectors.
- b8da766: Renamed to Laudro. The preview routes are now `/api/laudro-preview` and `/api/laudro-webhook` (move your route files and redeploy). Update the site's `webhook_url` in the dashboard to `/api/laudro-webhook`; the site starter keeps the old `/api/rb-webhook` path as an alias for one release. The preview cookie is `laudro_preview`; the old `rb_preview` cookie is still read and cleared on exit. The revalidate handler verifies `laudro-signature` (falling back to `rb-signature`) and uses `expandCacheTags` to revalidate both `rb:*` and `laudro:*` for every tag in the payload, which still uses `rb:*`.

### Patch Changes

- Updated dependencies [b8da766]
  - @laudrohq/sdk@0.3.0

## 0.1.1

### Patch Changes

- 0b65fae: The SDK runs outside Next.js. New entries: `@laudrohq/sdk/core` (no framework code, for Node scripts, CLIs and MCP servers; `createClient` takes an optional `readInit` hook) and `@laudrohq/sdk/next` (Next.js cache tags and revalidate, server-only). The root entry still points at `/next`. Form writes (`bookingRequests`, `eventRequests`, `contact`) now send an `Idempotency-Key` header automatically (or your `idempotencyKey`) and retry on network errors, 5xx and 429. Site-kit imports `/next`.
- Updated dependencies [0b65fae]
  - @laudrohq/sdk@0.2.0

## 0.1.0

### Minor Changes

- 23f8113: Menu items gain optional `tagline` and `ingredients` texts. Deploy the API before using this SDK version, because the SDK parses responses strictly.

### Patch Changes

- Updated dependencies [23f8113]
  - @laudrohq/sdk@0.1.0
