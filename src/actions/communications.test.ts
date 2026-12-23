import { beforeEach, describe, expect, it, vi } from "vitest";

function createCommunicationFormData(
  overrides?: Partial<
    Record<"locale", string> & {
      booksOptIn: boolean;
      generalUpdatesOptIn: boolean;
      lessonsOptIn: boolean;
    }
  >,
) {
  const formData = new FormData();
  formData.set("locale", overrides?.locale ?? "en");

  if (overrides?.booksOptIn) {
    formData.set("books_opt_in", "true");
  }

  if (overrides?.generalUpdatesOptIn) {
    formData.set("general_updates_opt_in", "true");
  }

  if (overrides?.lessonsOptIn) {
    formData.set("lessons_opt_in", "true");
  }

  return formData;
}

function createPreferenceLinkFormData(email: string) {
  const formData = new FormData();
  formData.set("email", email);
  formData.set("locale", "en");
  return formData;
}

async function loadCommunicationsModule(options?: {
  authContext?: {
    supabase: object;
    user: {
      email?: string | null;
      id: string;
      user_metadata?: Record<string, unknown>;
    };
  } | null;
  contactExists?: boolean;
  hasStorageEnv?: boolean;
  profile?: { email: string | null; full_name: string | null } | null;
  rateLimitOk?: boolean;
}) {
  vi.resetModules();

  const revalidatePathMock = vi.fn();
  const applyAudiencePreferencesMock = vi.fn().mockResolvedValue({
    id: "audience_123",
  });
  const createAudiencePreferenceRequestMock = vi.fn().mockResolvedValue(
    options?.contactExists === false
      ? null
      : {
          contact: { full_name: "Reader" },
          request: { id: "request_123" },
          token: "private-token",
        },
  );
  const consumeRateLimitMock = vi.fn().mockResolvedValue({
    ok: options?.rateLimitOk ?? true,
    remaining: 2,
    resetAt: Date.now() + 60_000,
    retryAfterMs: 60_000,
  });
  const queueLoggedNotificationEmailMock = vi.fn().mockResolvedValue({
    eventId: "event_123",
    jobId: "job_123",
    success: true,
  });
  const getAuthenticatedServerContextMock = vi.fn().mockResolvedValue(
    options?.authContext === undefined
      ? {
          supabase: {},
          user: {
            email: "user@example.com",
            id: "user-1",
            user_metadata: {
              full_name: "Kyrillos Wannes",
            },
          },
        }
      : options.authContext,
  );

  vi.doMock("next/cache", () => ({
    revalidatePath: revalidatePathMock,
  }));
  vi.doMock("next/navigation", () => ({
    redirect: vi.fn(),
  }));
  vi.doMock("@/features/communications/lib/server/audience", () => ({
    applyAudiencePreferences: applyAudiencePreferencesMock,
    COMMUNICATIONS_POLICY_VERSION: "privacy-2026-06-22",
  }));
  vi.doMock("@/features/communications/lib/server/optInRequests", () => ({
    confirmAudienceOptInRequest: vi.fn(),
  }));
  vi.doMock("@/features/communications/lib/server/preferenceRequests", () => ({
    applyAudiencePreferenceRequest: vi.fn(),
    buildAudiencePreferenceUrl: vi.fn(
      () =>
        "https://example.com/en/communications/preferences?token=private-token",
    ),
    createAudiencePreferenceRequest: createAudiencePreferenceRequestMock,
  }));
  vi.doMock("@/features/profile/lib/server/queries", () => ({
    getProfile: vi.fn().mockResolvedValue(
      options?.profile === undefined
        ? {
            email: "user@example.com",
            full_name: "Kyrillos Wannes",
          }
        : options.profile,
    ),
  }));
  vi.doMock("@/lib/notifications/events", () => ({
    queueLoggedNotificationEmail: queueLoggedNotificationEmailMock,
  }));
  vi.doMock("@/lib/rateLimit", () => ({
    consumeRateLimit: consumeRateLimitMock,
    getClientRateLimitIdentifier: vi.fn().mockResolvedValue("client-hash"),
    getSensitiveRateLimitIdentifier: vi.fn(() => "email-hash"),
    hasAvailableRateLimitProtection: vi.fn(() => true),
  }));
  vi.doMock("@/lib/supabase/auth", () => ({
    getAuthenticatedServerContext: getAuthenticatedServerContextMock,
  }));
  vi.doMock("@/lib/supabase/serviceRole", () => ({
    hasSupabaseServiceRoleEnv: vi
      .fn()
      .mockReturnValue(options?.hasStorageEnv ?? true),
  }));

  const mod = await import("./communications");

  return {
    ...mod,
    applyAudiencePreferencesMock,
    consumeRateLimitMock,
    createAudiencePreferenceRequestMock,
    getAuthenticatedServerContextMock,
    queueLoggedNotificationEmailMock,
    revalidatePathMock,
  };
}

describe("communication actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns a friendly error when audience storage is unavailable", async () => {
    const {
      applyAudiencePreferencesMock,
      getAuthenticatedServerContextMock,
      updateCommunicationPreferences,
    } = await loadCommunicationsModule({
      hasStorageEnv: false,
    });

    await expect(
      updateCommunicationPreferences(createCommunicationFormData()),
    ).resolves.toEqual({
      message:
        "Could not update your communication preferences right now. Please try again later.",
      success: false,
    });

    expect(getAuthenticatedServerContextMock).not.toHaveBeenCalled();
    expect(applyAudiencePreferencesMock).not.toHaveBeenCalled();
  });

  it("requires an authenticated user", async () => {
    const { applyAudiencePreferencesMock, updateCommunicationPreferences } =
      await loadCommunicationsModule({
        authContext: null,
      });

    await expect(
      updateCommunicationPreferences(createCommunicationFormData()),
    ).resolves.toEqual({
      message: "You must be logged in to update communication preferences.",
      success: false,
    });

    expect(applyAudiencePreferencesMock).not.toHaveBeenCalled();
  });

  it("syncs selected topics and revalidates the dashboard", async () => {
    const {
      applyAudiencePreferencesMock,
      revalidatePathMock,
      updateCommunicationPreferences,
    } = await loadCommunicationsModule();

    await expect(
      updateCommunicationPreferences(
        createCommunicationFormData({
          booksOptIn: true,
          lessonsOptIn: true,
          locale: "nl",
        }),
      ),
    ).resolves.toEqual({
      message: "Communicatievoorkeuren bijgewerkt.",
      success: true,
    });

    expect(applyAudiencePreferencesMock).toHaveBeenCalledWith({
      actor: "authenticated_user",
      booksOptIn: true,
      email: "user@example.com",
      fullName: "Kyrillos Wannes",
      generalUpdatesOptIn: false,
      lessonsOptIn: true,
      locale: "nl",
      policyVersion: "privacy-2026-06-22",
      profileId: "user-1",
      source: "dashboard",
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/en/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/nl/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin");
  });

  it("uses verified auth.user.email instead of mutable profile.email", async () => {
    const { applyAudiencePreferencesMock, updateCommunicationPreferences } =
      await loadCommunicationsModule({
        profile: {
          email: "victim@example.com",
          full_name: "Attacker Name",
        },
      });

    await expect(
      updateCommunicationPreferences(
        createCommunicationFormData({
          generalUpdatesOptIn: true,
        }),
      ),
    ).resolves.toMatchObject({
      success: true,
    });

    expect(applyAudiencePreferencesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "user@example.com",
      }),
    );
  });

  it("returns the same preference-link response for present and absent contacts", async () => {
    const present = await loadCommunicationsModule({ contactExists: true });
    const presentResult = await present.requestAudiencePreferenceLink(
      null,
      createPreferenceLinkFormData("reader@example.com"),
    );
    expect(present.queueLoggedNotificationEmailMock).toHaveBeenCalledOnce();

    const absent = await loadCommunicationsModule({ contactExists: false });
    const absentResult = await absent.requestAudiencePreferenceLink(
      null,
      createPreferenceLinkFormData("unknown@example.com"),
    );
    expect(absent.queueLoggedNotificationEmailMock).not.toHaveBeenCalled();
    expect(absentResult).toEqual(presentResult);
  });

  it("rate limits preference-link requests by both client and normalized email hash", async () => {
    const {
      consumeRateLimitMock,
      createAudiencePreferenceRequestMock,
      requestAudiencePreferenceLink,
    } = await loadCommunicationsModule({ rateLimitOk: false });

    await expect(
      requestAudiencePreferenceLink(
        null,
        createPreferenceLinkFormData(" READER@Example.com "),
      ),
    ).resolves.toMatchObject({ success: true });

    expect(consumeRateLimitMock).toHaveBeenCalledTimes(2);
    expect(consumeRateLimitMock).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: "client-hash",
        namespace: "audience-preferences-client",
      }),
    );
    expect(consumeRateLimitMock).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: "email-hash",
        namespace: "audience-preferences-email",
      }),
    );
    expect(createAudiencePreferenceRequestMock).not.toHaveBeenCalled();
  });
});
