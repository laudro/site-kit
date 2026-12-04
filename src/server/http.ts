import { PROBLEM_CONTENT_TYPE, type Problem } from "@laudrohq/sdk/next";

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });
}

/**
 * Problem `type` URI like the API's: `<api url>/problems/<code>`. The API url is the handler's
 * `apiUrl` option, else `LAUDRO_API_URL`; `about:blank` when neither is set.
 */
export function problemType(code: string, apiUrl?: string): string {
  const base = (apiUrl ?? process.env.LAUDRO_API_URL ?? "")
    .replace(/\/+$/, "")
    .replace(/\/v1$/, "");
  return base ? `${base}/problems/${code}` : "about:blank";
}

export function problem(status: number, title: string, extra: Partial<Problem> = {}): Response {
  const body: Problem = { type: "about:blank", title, status, ...extra };
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": PROBLEM_CONTENT_TYPE, "cache-control": "no-store" },
  });
}

/**
 * The visitor's IP as the site's host saw it. `x-real-ip` first (set by Vercel and most
 * proxies), then the first `x-forwarded-for` entry. Undefined when neither is there.
 */
export function visitorIp(req: Request): string | undefined {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd ? fwd.slice(0, 64) : undefined;
}

/**
 * Same-origin check for browser POSTs. A request without Origin (curl, server to server) is
 * allowed; the API's form token and rate limits still apply.
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host.split(",")[0]?.trim();
  } catch {
    return false;
  }
}

/** Read at most `max` bytes of the body as text; null when it is bigger. */
export async function readLimited(req: Request, max: number): Promise<string | null> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > max) return null;
  const text = await req.text();
  return new TextEncoder().encode(text).byteLength > max ? null : text;
}
