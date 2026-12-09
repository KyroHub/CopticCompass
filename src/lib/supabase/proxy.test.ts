import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getUserMock = vi.fn();
const createServerClientMock = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => createServerClientMock(...args),
}));

vi.mock("@/lib/supabase/config", () => ({
  getAuthUnavailableLoginPath: (path: string) =>
    `/login?state=auth-unavailable&redirect_to=${encodeURIComponent(path)}`,
  getLoginPath: (path: string) =>
    `/login?redirect_to=${encodeURIComponent(path)}`,
  getSupabaseRuntimeEnv: () => ({
    anonKey: "anon-key",
    url: "https://project.supabase.co",
  }),
}));

describe("updateSession proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createServerClientMock.mockImplementation(
      (
        _url: string,
        _key: string,
        options: {
          cookies: {
            setAll: (
              cookies: Array<{ name: string; options?: object; value: string }>,
            ) => void;
          };
        },
      ) => ({
        auth: {
          getUser: async () => {
            options.cookies.setAll([
              {
                name: "sb-project-auth-token",
                options: { path: "/" },
                value: "refreshed-token",
              },
            ]);
            return getUserMock();
          },
        },
      }),
    );
  });

  it("skips Supabase auth refresh on /en/practice for anonymous visitors without sb-* cookies", async () => {
    const { updateSession } = await import("./proxy");
    const request = new NextRequest(
      "https://www.copticcompass.com/en/practice",
    );

    const response = await updateSession(request);

    expect(response.status).toBe(200);
    expect(createServerClientMock).not.toHaveBeenCalled();
  });

  it("refreshes cookies on /en/practice when sb-* cookies exist without redirecting on expired session", async () => {
    getUserMock.mockResolvedValueOnce({ data: { user: null } });
    const { updateSession } = await import("./proxy");
    const request = new NextRequest(
      "https://www.copticcompass.com/en/practice",
      {
        headers: {
          cookie: "sb-project-auth-token=expired-token",
        },
      },
    );

    const response = await updateSession(request);

    expect(createServerClientMock).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.cookies.get("sb-project-auth-token")?.value).toBe(
      "refreshed-token",
    );
  });

  it("redirects unauthenticated visitors on required auth routes like /en/dashboard", async () => {
    getUserMock.mockResolvedValueOnce({ data: { user: null } });
    const { updateSession } = await import("./proxy");
    const request = new NextRequest(
      "https://www.copticcompass.com/en/dashboard",
    );

    const response = await updateSession(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://www.copticcompass.com/login?redirect_to=%2Fen%2Fdashboard",
    );
  });
});
