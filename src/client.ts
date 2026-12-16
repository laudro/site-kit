"use client";
/**
 * `@laudrohq/site-kit/client`: hooks for client components. Forms post JSON to the
 * site's own route handlers (see `@laudrohq/site-kit/server`); the browser never talks
 * to the API. The components themselves live in the site (the starter's `src/components`).
 */
export { useFormToken, useLaudroForm, useRbForm, type FormStatus } from "./client/form";
export { sendTrack, usePageView } from "./client/track";
export {
  postReservation,
  useInstantReservation,
  type ReservationStatus,
  type UseInstantReservationOptions,
} from "./client/reservation";
