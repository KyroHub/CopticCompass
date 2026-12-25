import { beforeEach, describe, expect, it, vi } from "vitest";

class RedirectError extends Error {
  constructor(readonly destination: string) {
    super(`Redirected to ${destination}`);
  }
}

function createLoginFormData(
  overrides?: Partial<
    Record<"email" | "locale" | "password" | "redirectTo", string>
  >,
) {
  const formData = new FormData();
  formData.set("email", overrides?.email ?? "user@example.com");
  formData.set("locale", overrides?.locale ?? "en");
  formData.set("password", overrides?.password ?? "password123");

  if (overrides?.redirectTo !== undefined) {
    formData.set("redirectTo", overrides.redirectTo);
  }

  return formData;
}

function createPasswordUpdateFormData(
  overrides?: Partial<
    Record<"confirm_password" | "locale" | "password", string>
  >,
) {
  const formData = new FormData();
  formData.set("password", overrides?.password ?? "password123");
  formData.set(
    "confirm_password",
    overrides?.confirm_password ?? overrides?.password ?? "password123",
  );
  if (overrides?.locale !== undefined) {
    formData.set("locale", overrides.locale);
  }

  return formData;
}

async function loadAuthModule(options?: {
  hasEnv?: boolean;
  hasRateLimitProtection?: boolean;
  rateLimitError?: unknown;
  rateLimitOk?: boolean;
  signInTransportError?: unknown;
  user?: { id: string } | null;
}) {
  vi.resetModules();

  const revalidatePathMock = vi.fn();
  const consumeRateLimitMock = options?.rateLimitError
    ? vi.fn().mockRejectedValue(options.rateLimitError)
    : vi.fn().mockResolvedValue({
        ok: options?.rateLimitOk ?? true,
        remaining: 1,
        resetAt: Date.now() + 60_000,
        retryAfterMs: 60_000,
      });
  const getAuthUnavailableLoginPathMock = vi.fn((redirectTo?: string) =>
    redirectTo
      ? `/login?state=auth-unavailable&messageType=error&redirect_to=${encodeURIComponent(redirectTo)}`
      : "/login?state=auth-unavailable&messageType=error",
  );
  const signInWithPasswordMock = options?.signInTransportError
    ? vi.fn().mockRejectedValue(options.signInTransportError)
    : vi.fn().mockResolvedValue({ error: null });
  const signInWithOAuthMock = vi.fn().mockResolvedValue({
    data: {
      url: "https://accounts.google.com/mock",
    },
    error: null,
  });
  const signUpMock = vi.fn().mockResolvedValue({
    data: {
      session: null,
      user: { id: "user-1", user_metadata: {} },
    },
    error: null,
  });
  const signOutMock = vi.fn().mockResolvedValue({ error: null });
  const resetPasswordForEmailMock = vi.fn().mockResolvedValue({ error: null });
  const updateUserMock = vi.fn().mockResolvedValue({ error: null });
  const createClientMock = vi.fn().mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: {
          user: options?.user === undefined ? { id: "user-1" } : options.user,
        },
      }),
      resetPasswordForEmail: resetPasswordForEmailMock,
      signInWithOAuth: signInWithOAuthMock,
      signInWithPassword: signInWithPasswordMock,
      signOut: signOutMock,
      signUp: signUpMock,
      updateUser: updateUserMock,
    },
  });

  vi.doMock("next/cache", () => ({
    revalidatePath: revalidatePathMock,
  }));
  vi.doMock("next/navigation", () => ({
    redirect: vi.fn((destination: string) => {
      throw new RedirectError(destination);
    }),
  }));
  vi.doMock("@/lib/rateLimit", () => ({
    consumeRateLimit: consumeRateLimitMock,
    getClientRateLimitIdentifier: vi
      .fn()
      .mockResolvedValue("client-fingerprint"),
    getSensitiveRateLimitIdentifier: vi.fn((value: string) => `email:${value}`),
    hasAvailableRateLimitProtection: vi.fn(
      () => options?.hasRateLimitProtection ?? true,
    ),
  }));
  vi.doMock("@/lib/site", () => ({
    getSiteUrl: () => new URL("https://example.com"),
  }));
  vi.doMock("@/lib/supabase/config", () => ({
    getAuthUnavailableLoginPath: getAuthUnavailableLoginPathMock,
    getLoginPath: vi.fn((redirectTo?: string) =>
      redirectTo
        ? `/login?redirect_to=${encodeURIComponent(redirectTo)}`
        : "/login",
    ),
    hasSupabaseRuntimeEnv: vi.fn(() => options?.hasEnv ?? true),
  }));
  vi.doMock("@/lib/supabase/server", () => ({
    createClient: createClientMock,
  }));

  const mod = await import("./auth");

  return {
    ...mod,
    consumeRateLimitMock,
    createClientMock,
    getAuthUnavailableLoginPathMock,
    revalidatePathMock,
    resetPasswordForEmailMock,
    signInWithOAuthMock,
    signInWithPasswordMock,
    signOutMock,
    signUpMock,
    updateUserMock,
  };
}

describe("auth actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects login attempts when auth is unavailable", async () => {
    const { createClientMock, getAuthUnavailableLoginPathMock, login } =
      await loadAuthModule({
        hasEnv: false,
      });

    await expect(
      login(createLoginFormData({ redirectTo: "/dashboard" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=auth-unavailable&messageType=error&redirect_to=%2Fdashboard",
    });

    expect(getAuthUnavailableLoginPathMock).toHaveBeenCalledWith("/dashboard");
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("rejects invalid login input before contacting Supabase", async () => {
    const { createClientMock, login } = await loadAuthModule();

    await expect(
      login(createLoginFormData({ email: "bad-email", password: "" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=login-invalid-input&messageType=error&redirect_to=%2Fdashboard",
    });

    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("rate limits login attempts before contacting Supabase", async () => {
    const { createClientMock, login } = await loadAuthModule({
      rateLimitOk: false,
    });

    await expect(
      login(createLoginFormData({ redirectTo: "/dictionary" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=login-rate-limited&messageType=error&redirect_to=%2Fdictionary",
    });

    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("redirects login, signup, reset-password, and Google OAuth when shared rate limiting is unavailable", async () => {
    const {
      createClientMock,
      getAuthUnavailableLoginPathMock,
      login,
      resetPassword,
      signInWithGoogle,
      signInWithOAuthMock,
      signup,
    } = await loadAuthModule({
      hasRateLimitProtection: false,
    });

    await expect(
      login(createLoginFormData({ redirectTo: "/dictionary" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=auth-unavailable&messageType=error&redirect_to=%2Fdictionary",
    });
    await expect(signup(createLoginFormData())).rejects.toMatchObject({
      destination:
        "/login?state=auth-unavailable&messageType=error&redirect_to=%2Fdashboard",
    });
    await expect(
      resetPassword(createLoginFormData({ password: "password123" })),
    ).rejects.toMatchObject({
      destination: "/login?state=auth-unavailable&messageType=error",
    });
    await expect(
      signInWithGoogle(createLoginFormData({ redirectTo: "/dashboard" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=auth-unavailable&messageType=error&redirect_to=%2Fdashboard",
    });

    expect(getAuthUnavailableLoginPathMock).toHaveBeenCalledWith("/dictionary");
    expect(getAuthUnavailableLoginPathMock).toHaveBeenCalledWith("/dashboard");
    expect(getAuthUnavailableLoginPathMock).toHaveBeenCalledWith();
    expect(createClientMock).not.toHaveBeenCalled();
    expect(signInWithOAuthMock).not.toHaveBeenCalled();
  });

  it("fails closed to auth-unavailable when the rate-limit backend throws a transport error", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const {
      createClientMock,
      login,
      resetPassword,
      signInWithGoogle,
      signup,
      updatePasswordFromDashboard,
    } = await loadAuthModule({
      rateLimitError: new TypeError("fetch failed"),
    });

    await expect(
      login(createLoginFormData({ redirectTo: "/dashboard" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=auth-unavailable&messageType=error&redirect_to=%2Fdashboard",
    });
    await expect(
      signup(createLoginFormData({ redirectTo: "/dashboard" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=auth-unavailable&messageType=error&redirect_to=%2Fdashboard",
    });
    await expect(
      resetPassword(createLoginFormData({ password: "password123" })),
    ).rejects.toMatchObject({
      destination: "/login?state=auth-unavailable&messageType=error",
    });
    await expect(
      signInWithGoogle(createLoginFormData({ redirectTo: "/dashboard" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=auth-unavailable&messageType=error&redirect_to=%2Fdashboard",
    });
    await expect(
      updatePasswordFromDashboard(
        createPasswordUpdateFormData({ locale: "nl" }),
      ),
    ).resolves.toEqual({
      error: "Authenticatie is momenteel niet beschikbaar.",
      success: false,
    });
    expect(createClientMock).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("fails closed to auth-unavailable when Supabase sign-in throws a transport error", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { login } = await loadAuthModule({
      signInTransportError: new TypeError("fetch failed"),
    });

    await expect(
      login(createLoginFormData({ redirectTo: "/dashboard" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=auth-unavailable&messageType=error&redirect_to=%2Fdashboard",
    });
    errorSpy.mockRestore();
  });

  it("normalizes login credentials and redirects to a safe local path", async () => {
    const { login, revalidatePathMock, signInWithPasswordMock } =
      await loadAuthModule();

    await expect(
      login(
        createLoginFormData({
          email: " USER@Example.com ",
          password: "password123",
          redirectTo: "https://evil.example",
        }),
      ),
    ).rejects.toMatchObject({
      destination: "/dashboard",
    });

    expect(signInWithPasswordMock).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "password123",
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/en/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/nl/dashboard");
    expect(revalidatePathMock).not.toHaveBeenCalledWith("/", "layout");
  });

  it("rejects invalid signup input before contacting Supabase", async () => {
    const { createClientMock, signup } = await loadAuthModule();

    await expect(
      signup(createLoginFormData({ email: "invalid", password: "short" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=signup-invalid-input&messageType=error&redirect_to=%2Fdashboard",
    });

    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("redirects to the email confirmation state when signup has no session", async () => {
    const { revalidatePathMock, signup, signUpMock } = await loadAuthModule();

    await expect(signup(createLoginFormData())).rejects.toMatchObject({
      destination:
        "/login?state=signup-check-email&messageType=success&redirect_to=%2Fdashboard",
    });

    expect(signUpMock).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "password123",
      options: {
        emailRedirectTo:
          "https://example.com/login?state=signup-confirmed&messageType=success&redirect_to=%2Fdashboard",
      },
    });
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("uses the configured site URL for reset-password callbacks", async () => {
    const { resetPassword, resetPasswordForEmailMock } = await loadAuthModule();

    await expect(
      resetPassword(createLoginFormData({ password: "password123" })),
    ).rejects.toMatchObject({
      destination: "/forgot-password?state=forgot-success&messageType=success",
    });

    expect(resetPasswordForEmailMock).toHaveBeenCalledWith("user@example.com", {
      redirectTo: "https://example.com/auth/callback?next=/update-password",
    });
  });

  it("uses the configured site URL for Google OAuth callbacks", async () => {
    const { signInWithGoogle, signInWithOAuthMock } = await loadAuthModule();

    await expect(
      signInWithGoogle(
        createLoginFormData({
          redirectTo: "https://evil.example/phish",
        }),
      ),
    ).rejects.toMatchObject({
      destination: "https://accounts.google.com/mock",
    });

    expect(signInWithOAuthMock).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "https://example.com/auth/callback?next=%2Fdashboard",
      },
    });
  });

  it("rate limits Google OAuth sign-in attempts before contacting Supabase", async () => {
    const {
      consumeRateLimitMock,
      createClientMock,
      signInWithGoogle,
      signInWithOAuthMock,
    } = await loadAuthModule({
      rateLimitOk: false,
    });

    await expect(
      signInWithGoogle(createLoginFormData({ redirectTo: "/en/practice" })),
    ).rejects.toMatchObject({
      destination:
        "/login?state=login-rate-limited&messageType=error&redirect_to=%2Fen%2Fpractice",
    });

    expect(consumeRateLimitMock).toHaveBeenCalledWith(
      expect.objectContaining({
        namespace: "auth:oauth",
      }),
    );
    expect(createClientMock).not.toHaveBeenCalled();
    expect(signInWithOAuthMock).not.toHaveBeenCalled();
  });

  it("signs out and redirects back to login", async () => {
    const { logout, revalidatePathMock, signOutMock } = await loadAuthModule();

    await expect(logout()).rejects.toMatchObject({
      destination: "/login?redirect_to=%2Fdashboard",
    });

    expect(signOutMock).toHaveBeenCalled();
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/en/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/nl/dashboard");
    expect(revalidatePathMock).not.toHaveBeenCalledWith("/", "layout");
  });

  it("returns an inline error when dashboard password confirmation does not match", async () => {
    const { createClientMock, updatePasswordFromDashboard } =
      await loadAuthModule();

    await expect(
      updatePasswordFromDashboard(
        createPasswordUpdateFormData({
          password: "password123",
          confirm_password: "password124",
        }),
      ),
    ).resolves.toEqual({
      success: false,
      error: "Passwords do not match.",
    });

    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("updates the password from the dashboard without redirecting", async () => {
    const { revalidatePathMock, updatePasswordFromDashboard, updateUserMock } =
      await loadAuthModule();

    await expect(
      updatePasswordFromDashboard(createPasswordUpdateFormData()),
    ).resolves.toEqual({
      success: true,
    });

    expect(updateUserMock).toHaveBeenCalledWith({
      password: "password123",
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/en/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/nl/dashboard");
    expect(revalidatePathMock).not.toHaveBeenCalledWith("/", "layout");
  });

  it("returns a helpful dashboard password error when no authenticated user is present", async () => {
    const { updatePasswordFromDashboard } = await loadAuthModule({
      user: null,
    });

    await expect(
      updatePasswordFromDashboard(createPasswordUpdateFormData()),
    ).resolves.toEqual({
      success: false,
      error: "You must be logged in to update your password.",
    });
  });

  it("preserves Dutch locale redirects and localizes dashboard password errors in Dutch", async () => {
    const { login, updatePasswordFromDashboard } = await loadAuthModule({
      user: null,
    });

    await expect(
      updatePasswordFromDashboard(
        createPasswordUpdateFormData({
          locale: "nl",
          password: "password123",
          confirm_password: "password124",
        }),
      ),
    ).resolves.toEqual({
      success: false,
      error: "De wachtwoorden komen niet overeen.",
    });

    await expect(
      updatePasswordFromDashboard(
        createPasswordUpdateFormData({
          locale: "nl",
        }),
      ),
    ).resolves.toEqual({
      success: false,
      error: "U moet ingelogd zijn om uw wachtwoord bij te werken.",
    });

    await expect(
      login(
        createLoginFormData({
          locale: "nl",
        }),
      ),
    ).rejects.toMatchObject({
      destination: "/nl/dashboard",
    });
  });
});
