import "server-only";
/**
 * `@laudrohq/site-kit/server`: route handler factories for a Next.js site. Each one keeps the
 * site secret on the server; the browser only talks to the site's own routes.
 */
export { createRevalidateHandler, type RevalidateHandlerOptions } from "./server/revalidate";
export {
  createBookingTimesHandler,
  createFormHandler,
  createFormTokenHandler,
  createReservationAvailabilityHandler,
  createReservationHandler,
  createTrackHandler,
  type BookingTimesHandlerOptions,
  type FormHandlerOptions,
  type FormKind,
  type FormTokenHandlerOptions,
  type ReservationAvailabilityHandlerOptions,
  type ReservationHandlerOptions,
  type TrackHandlerOptions,
} from "./server/forms";
export {
  createGuestBookingHandler,
  loadGuestBooking,
  type GuestBookingHandlerOptions,
  type GuestBookingResult,
} from "./server/guest";
export {
  createPreviewExitHandler,
  createPreviewHandler,
  getPreviewAwareClient,
  PREVIEW_COOKIE,
  type PreviewHandlerOptions,
} from "./server/preview";
export { sameOrigin, visitorIp } from "./server/http";
