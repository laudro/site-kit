/**
 * `@laudrohq/site-kit`: plain logic for a restaurant site on Next.js. No components and
 * no CSS; the site owns those (see the starter's `src/components`). Client hooks live in
 * `@laudrohq/site-kit/client`, route handlers in `@laudrohq/site-kit/server`.
 */
export {
  absoluteUrl,
  localePath,
  ogLocale,
  routeMap,
  safePath,
  servedLangs,
  splitLocale,
  type RouteMap,
  type RoutePage,
  type SiteLang,
  type SiteLanguages,
} from "./lang";
export { dictionary, type Dictionary } from "./i18n";
export {
  hasPack,
  messages,
  PACK_LANGS,
  setSiteMessages,
  word,
  type MessageValue,
  type Messages,
  type PackFile,
  type PluralForms,
} from "./messages";
export {
  addDays,
  capitalize,
  formatDate,
  formatDayMonth,
  formatMoney,
  formatTime,
  isoDateIn,
  localeOf,
  moneyAmount,
} from "./format";
export {
  addIsoWeeks,
  closedNoticeText,
  dayRowView,
  describeOpenStatus,
  groupHasDay,
  groupWeekly,
  groupWeeklyDetailed,
  hoursRange,
  intervalsLabel,
  isoWeek,
  isoWeekday,
  openStatus,
  specialDays,
  specialDaysFrom,
  specialRowView,
  splitSpecialDays,
  upcomingDays,
  weekRowLabels,
  weeklyPattern,
  type OpenStatus,
  type SpecialDay,
  type WeeklyGroup,
  type WeeklySlot,
} from "./hours";
export {
  jsonLdScript,
  menuJsonLd,
  openingHoursSpecification,
  restaurantJsonLd,
  type RestaurantJsonLdInput,
} from "./jsonld";
export {
  alternatesFor,
  buildLlmsTxt,
  buildRobots,
  buildSitemap,
  type LlmsTxtInput,
  type LocalizedPaths,
  type SitemapEntry,
  type SitemapRoute,
} from "./seo";
export {
  ALLERGEN_CODES,
  allergenLetter,
  allergenName,
  uniqueAllergens,
  type AllergenCodes,
} from "./allergens";
export { menuAllergens, menuHeadings, priceLabel, soldOutUntilLabel } from "./menu";
export {
  hasLunchFrom,
  hasLunchOffer,
  lunchDayLabel,
  lunchEmpty,
  lunchIsToday,
  lunchServed,
} from "./lunch";
export { eventAvailability, eventDateParts } from "./events";
export { blockCta, blockHeadingLevel, blockString, safeHref, safeImageSrc } from "./blocks";
export { contactPayload, mailtoHref, telHref } from "./contact";
export {
  bookingDayCount,
  bookingDays,
  bookingPayload,
  bookingRequestPayload,
  bookingSlots,
  bookingSummary,
  clampParty,
  initialParty,
  maxBookingDate,
  partyLimits,
} from "./booking";
export {
  createReservationSession,
  formatAlternatives,
  instantFor,
  reservationWords,
  type ReservationReply,
  type ReservationResult,
  type ReservationSend,
  type ReservationSessionOptions,
  type ReservationWords,
} from "./reservations";
export { budgetToCents, EVENT_KINDS, packagePriceLabel } from "./event-request";
export {
  cleanInt,
  cleanText,
  clientFieldErrors,
  failureMessage,
  submitFailure,
  TOKEN_MAX_AGE_MS,
  TOKEN_MIN_AGE_MS,
} from "./forms";
export { createRepeatGuard, MOBILE_QUERY, trackBody } from "./track";
export { nextTabIndex } from "./tabs";
