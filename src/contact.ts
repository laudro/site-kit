import { cleanText } from "./forms";

/** `tel:` link for a phone number: keeps digits and a leading plus. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^+\d]/g, "")}`;
}

/** `mailto:` link for an e-mail address. */
export function mailtoHref(email: string): string {
  return `mailto:${email}`;
}

/**
 * Body of the contact form from cleaned field values. Required text defaults to "" so the
 * schema reports it as missing; a missing or blank phone sends no `phone` key (the API refuses
 * `""`).
 */
export function contactPayload(v: {
  name?: string | undefined;
  email?: string | undefined;
  phone?: string | undefined;
  message?: string | undefined;
}): { name: string; email: string; phone?: string; message: string } {
  const phone = cleanText(v.phone);
  return {
    name: v.name ?? "",
    email: v.email ?? "",
    ...(phone === undefined ? {} : { phone }),
    message: v.message ?? "",
  };
}
