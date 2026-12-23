import { beforeEach, describe, expect, it, vi } from "vitest";

async function loadCallbackRoute(options?: {
  exchangeError?: unknown;
  siteUrl?: string;
}) {
  vi.resetModules();

  const exchangeCodeForSessionMock = vi
    .fn()
    .mockResolvedValue({ error: options?.exchangeError ?? null });

  vi.doMock("@/lib/supabase/server", () => ({
    createClient: vi.fn().mockResolvedValue({
      auth: {
        exchangeCodeForSession: exchangeCodeForSessionMock,
      },
    }),
  }));
  vi.doMock("@/lib/site", () => ({
    getSiteUrl: () =>
      new URL(options?.siteUrl ?? "https://www.copticcompass.com"),
  }));

  const mod = await import("./route");

  return {
    ...mod,
    exchangeCodeForSessionMock,
  };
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

  it("falls back to the dashboard when next points to an unsafe destination", async () => {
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

  it("redirects to the login error state when code exchange fails", async () => {
    const { GET } = await loadCallbackRoute({
      exchangeError: new Error("invalid grant"),
    });

    const response = await GET(
      new Request("https://www.copticcompass.com/auth/callback?code=expired"),
    );

    expect(response.headers.get("location")).toBe(
      "https://www.copticcompass.com/login?state=login-error&messageType=error",
    );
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
