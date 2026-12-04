import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
const set = vi.fn((name: string, value: string) => void jar.set(name, value));
const del = vi.fn((name: string) => void jar.delete(name));
const disable = vi.fn();
let draft = true;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined),
    set,
    delete: del,
  }),
  draftMode: async () => ({ isEnabled: draft, enable: vi.fn(), disable }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));

import {
  createPreviewExitHandler,
  createPreviewHandler,
  getPreviewAwareClient,
  PREVIEW_COOKIE,
} from "../src/server/preview";

beforeEach(() => {
  jar.clear();
  set.mockClear();
  del.mockClear();
  draft = true;
});

const base = () => {
  const withPreview = vi.fn((t: string) => ({ token: t }));
  return { withPreview } as never;
};

describe("preview cookie", () => {
  it("sets the laudro_preview cookie", async () => {
    expect(PREVIEW_COOKIE).toBe("laudro_preview");
    const client = {
      checkPreview: async () => ({ valid: true, path: "/", expires_at: "2030-01-01T00:00:00Z" }),
    };
    const h = createPreviewHandler({ client: () => client as never });
    await expect(h(new Request("http://x/api/laudro-preview?token=ldp1.a.b"))).rejects.toThrow(
      "redirect:/",
    );
    expect(set).toHaveBeenCalledWith("laudro_preview", "ldp1.a.b", expect.any(Object));
  });

  it("reads the new cookie first and falls back to the legacy rb_preview", async () => {
    jar.set("rb_preview", "rbp1.old");
    const b = base();
    expect(await getPreviewAwareClient(b)).toEqual({ token: "rbp1.old" });
    jar.set("laudro_preview", "ldp1.new");
    expect(await getPreviewAwareClient(b)).toEqual({ token: "ldp1.new" });
  });

  it("clears both cookies on exit", async () => {
    await expect(createPreviewExitHandler()(new Request("http://x/exit"))).rejects.toThrow(
      "redirect:",
    );
    expect(disable).toHaveBeenCalled();
    expect(del.mock.calls.map((c) => c[0]).sort()).toEqual(["laudro_preview", "rb_preview"]);
  });
});
