import type { LaudroClient } from "@laudrohq/sdk/next";
import { cookies, draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { safePath } from "../lang";
import { json } from "./http";

export const PREVIEW_COOKIE = "laudro_preview";
/** Cookie name before the rename. Read as a fallback and cleared on exit. */
export const LEGACY_PREVIEW_COOKIE = "rb_preview";

export interface PreviewHandlerOptions {
  client: () => LaudroClient | null;
}

/**
 * Route handler for `/api/laudro-preview?token=...&path=/menu`. Checks the token with the API,
 * turns on Draft Mode and keeps the token in an httpOnly cookie until it expires.
 */
export function createPreviewHandler(o: PreviewHandlerOptions) {
  return async function GET(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const token = url.searchParams.get("token");
    if (!token || token.length > 4096) return json({ error: "missing_token" }, 400);
    const rb = o.client();
    if (!rb) return json({ error: "not_configured" }, 503);
    let check: Awaited<ReturnType<LaudroClient["checkPreview"]>>;
    try {
      check = await rb.checkPreview(token);
    } catch {
      return json({ error: "invalid_token" }, 401);
    }
    if (!check.valid) return json({ error: "invalid_token" }, 401);
    (await draftMode()).enable();
    (await cookies()).set(PREVIEW_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: new Date(check.expires_at),
    });
    redirect(safePath(url.searchParams.get("path") ?? check.path));
  };
}

/** Route handler for `/api/laudro-preview/exit?path=/`. Turns Draft Mode off. */
export function createPreviewExitHandler() {
  return async function GET(req: Request): Promise<Response> {
    (await draftMode()).disable();
    const jar = await cookies();
    jar.delete(PREVIEW_COOKIE);
    jar.delete(LEGACY_PREVIEW_COOKIE);
    redirect(safePath(new URL(req.url).searchParams.get("path")));
  };
}

/**
 * The client to read with on a page: the preview client while Draft Mode is on, else `base`.
 * Reads cookies only in Draft Mode, so normal pages stay static.
 */
export async function getPreviewAwareClient(base: LaudroClient): Promise<LaudroClient> {
  const dm = await draftMode();
  if (!dm.isEnabled) return base;
  const jar = await cookies();
  const token = (jar.get(PREVIEW_COOKIE) ?? jar.get(LEGACY_PREVIEW_COOKIE))?.value;
  return token ? base.withPreview(token) : base;
}
