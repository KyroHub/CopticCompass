import { beforeEach, describe, expect, it, vi } from "vitest";

type CallbackRouteContext = {
  GET: typeof import("./route").GET;
  createClientMock: ReturnType<typeof vi.fn>;
  exchangeCodeForSessionMock: ReturnType<typeof vi.fn>;
};

async function loadCallbackRoute(options?: {
  exchangeError?: unknown;
  siteUrl?: string;
}) {
  vi.resetModules();

  const exchangeCodeForSessionMock = vi
    .fn()
    .mockResolvedValue({ error: options?.exchangeError ?? null });
  const createClientMock = vi.fn().mockResolvedValue({
    auth: {
      exchangeCodeForSession: exchangeCodeForSessionMock,
    },
  });

  vi.doMock("@/lib/supabase/server", () => ({
    createClient: createClientMock,
  }));
  vi.doMock("@/lib/site", () => ({
    getSiteUrl: () =>
      new URL(options?.siteUrl ?? "https://www.copticcompass.com"),
  }));

  const mod = await import("./route");

  return {
    ...mod,
    createClientMock,
    exchangeCodeForSessionMock,
  } satisfies CallbackRouteContext;
}

describe("auth callback route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to safe local paths after exchanging the auth code", async () => {
    const { GET, exchangeCodeForSessionMock } = await loadCallbackRoute();

    const response = await GET(
      new Request(
        "https://www.copticcompass.com/auth/callback?code=test-code&next=/update-password",
      ),
    );

    expect(exchangeCodeForSessionMock).toHaveBeenCalledWith("test-code");
    expect(response.headers.get("location")).toBe(
      "https://www.copticcompass.com/update-password",
    );
  });

  it("allows exact same-origin absolute redirects", async () => {
    const { GET } = await loadCallbackRoute();

    const response = await GET(
      new Request(
        "https://www.copticcompass.com/auth/callback?code=test-code&next=https://www.copticcompass.com/dashboard?tab=profile",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://www.copticcompass.com/dashboard?tab=profile",
    );
  });

  it("rejects attacker-controlled lookalike origins and falls back to the dashboard", async () => {
    const { GET } = await loadCallbackRoute();

    const response = await GET(
      new Request(
        "https://www.copticcompass.com/auth/callback?code=test-code&next=https://www.copticcompass.com.evil.example/steal",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://www.copticcompass.com/dashboard",
    );
  });

  it("rejects backslash and control-character open-redirect payloads", async () => {
    const { GET } = await loadCallbackRoute();

    for (const unsafeNext of [
      "/\\evil.example",
      "/%5Cevil.example",
      "/\t/evil.example",
      "https://www.copticcompass.com/\\evil.example",
    ]) {
      const url = new URL("https://www.copticcompass.com/auth/callback");
      url.searchParams.set("code", "test-code");
      url.searchParams.set("next", unsafeNext);

      const response = await GET(new Request(url));
      expect(response.headers.get("location")).toBe(
        "https://www.copticcompass.com/dashboard",
      );
    }
  });

  it("uses the configured site URL instead of the incoming request origin", async () => {
    const { GET } = await loadCallbackRoute({
      siteUrl: "https://www.copticcompass.com",
    });

    const response = await GET(
      new Request(
        "https://preview-host.example/auth/callback?code=test-code&next=/dashboard",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://www.copticcompass.com/dashboard",
    );
  });
});
