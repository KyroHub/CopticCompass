import { beforeEach, describe, expect, it, vi } from "vitest";

function createReportFormData(
  overrides?: Partial<
    Record<"commentary" | "entryId" | "language" | "reason", string>
  >,
) {
  const formData = new FormData();
  formData.set("language", overrides?.language ?? "en");
  formData.set("entryId", overrides?.entryId ?? "173");
  formData.set("reason", overrides?.reason ?? "translation");
  formData.set(
    "commentary",
    overrides?.commentary ??
      "The Dutch meaning could use a clearer gloss here.",
  );
  return formData;
}

async function loadDictionaryEntryActionsModule(options?: {
  authContext?: null;
  hasEnv?: boolean;
  hasRateLimitProtection?: boolean;
  insertError?: { code?: string; message?: string } | null;
  rateLimitOk?: boolean;
  sendEmailErrorMessage?: string;
}) {
  vi.resetModules();

  const insertMock = vi.fn(() => ({
    select: vi.fn(() => ({
      single: vi.fn().mockResolvedValue({
        data: { id: "report_123" },
        error: options?.insertError ?? null,
      }),
    })),
  }));
  const getAuthenticatedServerContextMock = vi.fn().mockResolvedValue(
    options?.authContext === null
      ? null
      : {
          supabase: { from: vi.fn(() => ({ insert: insertMock })) },
          user: { email: "reporter@example.com", id: "user-123" },
        },
  );
  const consumeRateLimitMock = vi.fn().mockResolvedValue({
    ok: options?.rateLimitOk ?? true,
    remaining: 4,
    resetAt: Date.now() + 60_000,
    retryAfterMs: 60_000,
  });
  const queueLoggedOwnerAlertEmailMock = vi
    .fn()
    .mockResolvedValue(
      options?.sendEmailErrorMessage
        ? { success: false, error: options.sendEmailErrorMessage }
        : { eventId: "event_123", jobId: "job_123", success: true },
    );

  vi.doMock("@/features/dictionary/lib/dictionary", () => ({
    getDictionaryEntryById: vi
      .fn()
      .mockReturnValue({ headword: "ϭⲟⲗ", id: 173 }),
  }));
  vi.doMock("@/lib/rateLimit", () => ({
    consumeRateLimit: consumeRateLimitMock,
    getUserRateLimitIdentifier: vi.fn().mockReturnValue("hashed-user-id"),
    hasAvailableRateLimitProtection: vi.fn(
      () => options?.hasRateLimitProtection ?? true,
    ),
  }));
  vi.doMock("@/lib/supabase/auth", () => ({
    getAuthenticatedServerContext: getAuthenticatedServerContextMock,
  }));
  vi.doMock("@/lib/supabase/config", () => ({
    hasSupabaseRuntimeEnv: vi.fn().mockReturnValue(options?.hasEnv ?? true),
  }));
  vi.doMock("@/lib/notifications/events", () => ({
    queueLoggedOwnerAlertEmail: queueLoggedOwnerAlertEmailMock,
  }));

  const mod = await import("./dictionaryEntryActions");

  return {
    ...mod,
    consumeRateLimitMock,
    getAuthenticatedServerContextMock,
    insertMock,
    queueLoggedOwnerAlertEmailMock,
  };
}

describe("dictionary entry actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    {
      label: "Supabase runtime env vars are missing",
      options: { hasEnv: false },
      form: { language: "nl" },
      error: "Het melden van lemma's is nog niet geconfigureerd.",
      expectAuthCalled: false,
      expectRateLimitCalled: false,
      expectInsertCalled: false,
    },
    {
      label: "the user is not authenticated",
      options: { authContext: null },
      form: undefined,
      error: "Please sign in before reporting an entry.",
      expectAuthCalled: true,
      expectRateLimitCalled: false,
      expectInsertCalled: false,
    },
    {
      label: "the report payload is invalid",
      options: undefined,
      form: { commentary: "too short", reason: "not-a-real-reason" },
      error: "Please choose a reason and include a short explanation.",
      expectAuthCalled: false,
      expectRateLimitCalled: false,
      expectInsertCalled: false,
    },
    {
      label: "report submissions are rate limited",
      options: { rateLimitOk: false },
      form: undefined,
      error:
        "Too many reports were sent recently. Please wait a bit before submitting another one.",
      expectAuthCalled: true,
      expectRateLimitCalled: true,
      expectInsertCalled: false,
    },
    {
      label: "shared rate limiting is unavailable",
      options: { hasRateLimitProtection: false },
      form: undefined,
      error:
        "Entry reporting is temporarily unavailable. Please try again later.",
      expectAuthCalled: true,
      expectRateLimitCalled: false,
      expectInsertCalled: false,
    },
    {
      label: "the entry_reports table is unavailable",
      options: {
        insertError: {
          code: "42P01",
          message: 'relation "entry_reports" does not exist',
        },
      },
      form: undefined,
      error: "Entry reports are not configured yet.",
      expectAuthCalled: true,
      expectRateLimitCalled: true,
      expectInsertCalled: true,
    },
  ])(
    "rejects entry report submission when $label",
    async ({
      error,
      expectAuthCalled,
      expectInsertCalled,
      expectRateLimitCalled,
      form,
      options,
    }) => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const {
        consumeRateLimitMock,
        getAuthenticatedServerContextMock,
        insertMock,
        queueLoggedOwnerAlertEmailMock,
        submitEntryReport,
      } = await loadDictionaryEntryActionsModule(options);

      await expect(
        submitEntryReport(null, createReportFormData(form)),
      ).resolves.toEqual({ success: false, error });

      expect(getAuthenticatedServerContextMock).toHaveBeenCalledTimes(
        expectAuthCalled ? 1 : 0,
      );
      expect(consumeRateLimitMock).toHaveBeenCalledTimes(
        expectRateLimitCalled ? 1 : 0,
      );
      expect(insertMock).toHaveBeenCalledTimes(expectInsertCalled ? 1 : 0);
      expect(queueLoggedOwnerAlertEmailMock).not.toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    },
  );

  it("stores a normalized report and still succeeds when the email notification fails", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { insertMock, queueLoggedOwnerAlertEmailMock, submitEntryReport } =
      await loadDictionaryEntryActionsModule({
        sendEmailErrorMessage: "Domain not verified",
      });

    await expect(
      submitEntryReport(
        null,
        createReportFormData({
          commentary:
            "  The Dutch translation looks too broad.\n\n  Maybe use a narrower gloss.  ",
        }),
      ),
    ).resolves.toEqual({
      success: true,
      message: "Thanks. Your report was submitted successfully.",
    });

    expect(insertMock).toHaveBeenCalledWith({
      commentary:
        "The Dutch translation looks too broad.\n\nMaybe use a narrower gloss.",
      entry_headword: "ϭⲟⲗ",
      entry_id: "173",
      reason: "translation",
      status: "open",
      user_id: "user-123",
    });
    expect(queueLoggedOwnerAlertEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        aggregateId: "report_123",
        aggregateType: "entry_report",
        eventType: "dictionary_entry_report_submitted",
        payload: expect.objectContaining({
          reporter_email: "re***@example.com",
        }),
        subject: "Coptic Compass entry report: ϭⲟⲗ (173)",
        text: expect.stringContaining("Reason: translation"),
      }),
    );

    consoleErrorSpy.mockRestore();
  });
});
