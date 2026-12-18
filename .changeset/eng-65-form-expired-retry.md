---
"@laudrohq/site-kit": minor
---

Forms no longer fail silently after a site secret rotation. The form token is signed with `@laudrohq/sdk` 0.12.0 (token version 2), so a form opened before the rotation still arrives. When the API answers 409 `form_expired`, `useLaudroForm` and `useInstantReservation` get one fresh token and send once more (the reservation with the same idempotency key); if that is refused too, they ask the guest to reload the page (new text `form.expired` in en, et and fi). `createFormHandler` passes every API refusal (400, 409, 422, 429) on to the browser with its status, never as 201.
