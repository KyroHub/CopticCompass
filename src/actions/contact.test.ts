import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function createContactFormData(
  overrides?: Partial<
    Record<
      "email" | "inquiryType" | "locale" | "message" | "name" | "website",
      string
    > & {
      booksUpdates: boolean;
      generalUpdates: boolean;
      lessonsUpdates: boolean;
    }
  >,
) {
  const formData = new FormData();
  formData.set("name", overrides?.name ?? "Kyrillos Wannes");
  formData.set("email", overrides?.email ?? "sender@example.com");
  formData.set("inquiryType", overrides?.inquiryType ?? "dictionary_feedback");
  formData.set("locale", overrides?.locale ?? "en");
  formData.set("message", overrides?.message ?? "Hello from the test suite.");

  if (overrides?.website !== undefined) {
    formData.set("website", overrides.website);
  }
  if (overrides?.booksUpdates) {
    formData.set("updates_books", "true");
  }
  if (overrides?.generalUpdates) {
    formData.set("updates_general", "true");
  }
  if (overrides?.lessonsUpdates) {
    formData.set("updates_lessons", "true");
  }

  return formData;
}

async function loadContactModule(options?: {
  hasRateLimitProtection?: boolean;
  hasStorageEnv?: boolean;
  insertError?: { code?: string; message?: string } | null;
  notificationResult?:
    | { error: string; success: false }
    | { eventId: string; jobId: string; success: true };
  rateLimitOk?: boolean;
}) {
  vi.resetModules();
  vi.stubEnv("CONTACT_EMAIL", "owner@example.com");

  const consumeRateLimitMock = vi.fn().mockResolvedValue({
    ok: options?.rateLimitOk ?? true,
    remaining: 1,
    resetAt: Date.now() + 60_000,
    retryAfterMs: 60_000,
  });
  const insertMock = vi.fn(() => ({
    select: vi.fn(() => ({
      single: vi.fn().mockResolvedValue({
        data: { id: "contact_123" },
        error: options?.insertError ?? null,
      }),
    })),
  }));
  const createServiceRoleClientMock = vi.fn().mockReturnValue({
    from: vi.fn(() => ({ insert: insertMock })),
  });
  const buildAudienceOptInConfirmationUrlMock = vi
    .fn()
    .mockReturnValue(
      "https://example.com/en/communications/confirm?token=test-token",
    );
  const createAudienceOptInRequestMock = vi.fn().mockResolvedValue({
    request: { id: "opt_in_123" },
    token: "test-token",
  });
  const queueLoggedNotificationEmailMock = vi.fn().mockResolvedValue(
    options?.notificationResult ?? {
      eventId: "event_123",
      jobId: "job_123",
      success: true,
    },
  );

  vi.doMock("@/lib/rateLimit", () => ({
    consumeRateLimit: consumeRateLimitMock,
    getClientRateLimitIdentifier: vi
      .fn()
      .mockResolvedValue("client-fingerprint"),
    hasAvailableRateLimitProtection: vi.fn(
      () => options?.hasRateLimitProtection ?? true,
    ),
  }));
  vi.doMock("@/lib/supabase/serviceRole", () => ({
    createServiceRoleClient: createServiceRoleClientMock,
    hasSupabaseServiceRoleEnv: vi
      .fn()
      .mockReturnValue(options?.hasStorageEnv ?? true),
  }));
  vi.doMock("@/features/communications/lib/server/optInRequests", () => ({
    buildAudienceOptInConfirmationUrl: buildAudienceOptInConfirmationUrlMock,
    createAudienceOptInRequest: createAudienceOptInRequestMock,
  }));
  vi.doMock("@/lib/notifications/events", () => ({
    queueLoggedNotificationEmail: queueLoggedNotificationEmailMock,
  }));

  const mod = await import("./contact");

  return {
    ...mod,
    buildAudienceOptInConfirmationUrlMock,
    consumeRateLimitMock,
    createAudienceOptInRequestMock,
    createServiceRoleClientMock,
    insertMock,
    queueLoggedNotificationEmailMock,
  };
}

describe("contact action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("silently accepts honeypot submissions without storing or notifying", async () => {
    const {
      createServiceRoleClientMock,
      queueLoggedNotificationEmailMock,
      sendContactEmail,
    } = await loadContactModule();

    await expect(
      sendContactEmail(
        null,
        createContactFormData({ website: "https://spam.example" }),
      ),
    ).resolves.toEqual({ success: true });

    expect(createServiceRoleClientMock).not.toHaveBeenCalled();
    expect(queueLoggedNotificationEmailMock).not.toHaveBeenCalled();
  });

  it.each([
    {
      label: "contact storage is unavailable",
      options: { hasStorageEnv: false },
      form: undefined,
      error: "Contact form storage is not configured yet.",
      expectRateLimitCalled: false,
      expectInsertCalled: false,
    },
    {
      label: "contact payload is invalid",
      options: undefined,
      form: { email: "invalid", inquiryType: "not-allowed", message: "bad" },
      error: "Please complete all fields with valid values.",
      expectRateLimitCalled: false,
      expectInsertCalled: false,
    },
    {
      label: "contact submissions are rate limited",
      options: { rateLimitOk: false },
      form: undefined,
      error:
        "Too many messages were sent from this connection. Please wait a few minutes and try again.",
      expectRateLimitCalled: true,
      expectInsertCalled: false,
    },
    {
      label: "shared rate limiting is unavailable",
      options: { hasRateLimitProtection: false },
      form: undefined,
      error:
        "The contact form is temporarily unavailable. Please try again later.",
      expectRateLimitCalled: false,
      expectInsertCalled: false,
    },
    {
      label: "contact_messages table is unavailable",
      options: {
        insertError: {
          code: "42P01",
          message: 'relation "contact_messages" does not exist',
        },
      },
      form: undefined,
      error: "Contact form storage is not configured yet.",
      expectRateLimitCalled: true,
      expectInsertCalled: true,
    },
  ])(
    "rejects contact submission when $label",
    async ({
      error,
      expectInsertCalled,
      expectRateLimitCalled,
      form,
      options,
    }) => {
      const {
        consumeRateLimitMock,
        insertMock,
        queueLoggedNotificationEmailMock,
        sendContactEmail,
      } = await loadContactModule(options);

      await expect(
        sendContactEmail(null, createContactFormData(form)),
      ).resolves.toEqual({ success: false, error });

      expect(consumeRateLimitMock).toHaveBeenCalledTimes(
        expectRateLimitCalled ? 1 : 0,
      );
      expect(insertMock).toHaveBeenCalledTimes(expectInsertCalled ? 1 : 0);
      expect(queueLoggedNotificationEmailMock).not.toHaveBeenCalled();
    },
  );

  it("stores normalized contact messages and sends both the owner alert and update confirmation request", async () => {
    const {
      buildAudienceOptInConfirmationUrlMock,
      createAudienceOptInRequestMock,
      insertMock,
      queueLoggedNotificationEmailMock,
      sendContactEmail,
    } = await loadContactModule();

    await expect(
      sendContactEmail(
        null,
        createContactFormData({
          email: " SENDER@Example.com ",
          inquiryType: "publication_inquiry",
          locale: "nl",
          message: "Hello\n\n  Kyrillos  ",
          name: "  Test User  ",
          booksUpdates: true,
          lessonsUpdates: true,
        }),
      ),
    ).resolves.toEqual({
      success: true,
      message:
        "Bericht succesvol verzonden. Controleer uw inbox om e-mailupdates te bevestigen.",
    });

    expect(insertMock).toHaveBeenCalledWith({
      email: "sender@example.com",
      inquiry_type: "publication_inquiry",
      locale: "nl",
      message: "Hello\n\nKyrillos",
      name: "Test User",
      wants_updates: true,
    });
    expect(queueLoggedNotificationEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        aggregateId: "contact_123",
        aggregateType: "contact_message",
        eventType: "contact_message_received",
        payload: expect.objectContaining({
          sender_email: "se***@example.com",
        }),
        replyTo: "sender@example.com",
        subject:
          "Coptic Compass contact: Publication / Book Inquiry from Test User",
        text: expect.stringContaining("Wants updates: yes"),
        to: "owner@example.com",
      }),
    );
    expect(createAudienceOptInRequestMock).toHaveBeenCalledWith({
      booksRequested: true,
      email: "sender@example.com",
      fullName: "Test User",
      generalUpdatesRequested: false,
      lessonsRequested: true,
      locale: "nl",
      source: "contact_form",
    });
    expect(buildAudienceOptInConfirmationUrlMock).toHaveBeenCalledWith(
      "nl",
      "test-token",
    );
    expect(queueLoggedNotificationEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        aggregateId: "opt_in_123",
        aggregateType: "audience_opt_in_request",
        eventType: "audience_opt_in_requested",
        payload: expect.objectContaining({ email: "se***@example.com" }),
        subject: "Bevestig uw Coptic Compass e-mailupdates",
        to: "sender@example.com",
        text: expect.stringContaining(
          "https://example.com/en/communications/confirm?token=test-token",
        ),
      }),
    );
  });

  it("returns success even if the owner alert email fails after the message is stored", async () => {
    const { insertMock, queueLoggedNotificationEmailMock, sendContactEmail } =
      await loadContactModule({
        notificationResult: { success: false, error: "Domain not verified" },
      });

    await expect(
      sendContactEmail(null, createContactFormData()),
    ).resolves.toEqual({
      success: true,
      message: "Message sent successfully. We'll reply soon.",
    });

    expect(insertMock).toHaveBeenCalledOnce();
    expect(queueLoggedNotificationEmailMock).toHaveBeenCalledOnce();
  });

  it("keeps the inquiry successful even if the update confirmation email cannot be sent", async () => {
    const { queueLoggedNotificationEmailMock, sendContactEmail } =
      await loadContactModule();

    queueLoggedNotificationEmailMock
      .mockResolvedValueOnce({
        eventId: "event_owner_1",
        jobId: "job_owner_1",
        success: true,
      })
      .mockResolvedValueOnce({
        success: false,
        error: "Provider unavailable",
      });

    await expect(
      sendContactEmail(null, createContactFormData({ generalUpdates: true })),
    ).resolves.toEqual({
      success: true,
      message:
        "Message sent successfully, but we could not send the update confirmation email just now.",
    });

    expect(queueLoggedNotificationEmailMock).toHaveBeenCalledTimes(2);
  });
});
