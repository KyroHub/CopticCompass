import { beforeEach, describe, expect, it, vi } from "vitest";

function createExerciseFormData(overrides?: {
  answers?: Record<string, string>;
  exerciseId?: string;
  exerciseLanguage?: string;
  extraAnswerKey?: string;
  lessonSlug?: string;
  submissionIntentId?: string;
}) {
  const formData = new FormData();
  formData.set("lessonSlug", overrides?.lessonSlug ?? "lesson-1");
  formData.set(
    "exerciseId",
    overrides?.exerciseId ?? "grammar.exercise.lesson01.001",
  );
  formData.set("exerciseLanguage", overrides?.exerciseLanguage ?? "en");
  formData.set(
    "submissionIntentId",
    overrides?.submissionIntentId ?? "intent_grammar_exercise_submission_123",
  );

  for (let i = 1; i <= 10; i += 1) {
    formData.set(
      `answer_q${i}`,
      overrides?.answers?.[`q${i}`] ?? `Answer ${i}`,
    );
  }

  if (overrides?.extraAnswerKey) {
    formData.set(overrides.extraAnswerKey, "Unexpected");
  }

  return formData;
}

async function loadExercisesModule(options?: {
  hasEnv?: boolean;
  hasRateLimitProtection?: boolean;
  insertError?: { code?: string; message?: string } | null;
  rateLimitOk?: boolean;
  recentDuplicate?: boolean;
  sendOwnerAlertResult?:
    | { error: string; success: false }
    | { eventId: string; jobId: string; success: true };
  user?: { email?: string | null; id: string } | null;
}) {
  vi.resetModules();

  const revalidatePathMock = vi.fn();
  const consumeRateLimitMock = vi.fn().mockResolvedValue({
    ok: options?.rateLimitOk ?? true,
    remaining: 1,
    resetAt: Date.now() + 60_000,
    retryAfterMs: 60_000,
  });
  const insertMock = vi.fn(() => ({
    select: vi.fn(() => ({
      single: vi.fn().mockResolvedValue({
        data: { id: "submission_123" },
        error: options?.insertError ?? null,
      }),
    })),
  }));
  const duplicateLookupQuery = {
    eq: vi.fn(() => duplicateLookupQuery),
    gte: vi.fn(() => duplicateLookupQuery),
    is: vi.fn(() => duplicateLookupQuery),
    limit: vi.fn(() => duplicateLookupQuery),
    maybeSingle: vi.fn().mockResolvedValue({
      data: options?.recentDuplicate ? { id: 2491727703 } : null,
      error: null,
    }),
    order: vi.fn(() => duplicateLookupQuery),
  };
  const getAuthenticatedServerContextMock = vi.fn().mockResolvedValue(
    options?.user === null
      ? null
      : {
          supabase: {
            from: vi.fn(() => ({
              select: vi.fn(() => duplicateLookupQuery),
              insert: insertMock,
            })),
          },
          user: options?.user ?? {
            email: "student@example.com",
            id: "user_123",
          },
        },
  );
  const queueLoggedOwnerAlertEmailMock = vi.fn().mockResolvedValue(
    options?.sendOwnerAlertResult ?? {
      eventId: "event_123",
      jobId: "job_123",
      success: true,
    },
  );

  vi.doMock("next/cache", () => ({
    revalidatePath: revalidatePathMock,
  }));
  vi.doMock("@/lib/rateLimit", () => ({
    consumeRateLimit: consumeRateLimitMock,
    getUserRateLimitIdentifier: vi.fn(() => "user-rate-limit-id"),
    hasAvailableRateLimitProtection: vi.fn(
      () => options?.hasRateLimitProtection ?? true,
    ),
  }));
  vi.doMock("@/lib/supabase/auth", () => ({
    getAuthenticatedServerContext: getAuthenticatedServerContextMock,
  }));
  vi.doMock("@/lib/supabase/config", () => ({
    hasSupabaseRuntimeEnv: vi.fn(() => options?.hasEnv ?? true),
  }));
  vi.doMock("@/lib/notifications/events", () => ({
    queueLoggedOwnerAlertEmail: queueLoggedOwnerAlertEmailMock,
  }));

  const mod = await import("./exercises");

  return {
    ...mod,
    consumeRateLimitMock,
    getAuthenticatedServerContextMock,
    insertMock,
    queueLoggedOwnerAlertEmailMock,
    revalidatePathMock,
  };
}

describe("exercise submission action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    {
      label: "Supabase auth is unavailable",
      options: { hasEnv: false },
      error: "Exercise submission is temporarily unavailable.",
      expectAuthCalled: false,
      expectRateLimitCalled: false,
    },
    {
      label: "the user is unauthenticated",
      options: { user: null },
      error: "Unauthorized. Please sign in first.",
      expectAuthCalled: true,
      expectRateLimitCalled: false,
    },
    {
      label: "submissions are rate limited",
      options: { rateLimitOk: false },
      error:
        "Too many submissions were received for this lesson. Please wait a bit before trying again.",
      expectAuthCalled: true,
      expectRateLimitCalled: true,
    },
    {
      label: "shared rate limiting is unavailable",
      options: { hasRateLimitProtection: false },
      error: "Exercise submission is temporarily unavailable.",
      expectAuthCalled: true,
      expectRateLimitCalled: false,
    },
  ])(
    "blocks exercise submission before writing when $label",
    async ({ error, expectAuthCalled, expectRateLimitCalled, options }) => {
      const {
        consumeRateLimitMock,
        getAuthenticatedServerContextMock,
        insertMock,
        submitExercise,
      } = await loadExercisesModule(options);

      await expect(
        submitExercise(null, createExerciseFormData()),
      ).resolves.toEqual({ success: false, error });

      expect(getAuthenticatedServerContextMock).toHaveBeenCalledTimes(
        expectAuthCalled ? 1 : 0,
      );
      expect(consumeRateLimitMock).toHaveBeenCalledTimes(
        expectRateLimitCalled ? 1 : 0,
      );
      expect(insertMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      label: "unexpected answer keys",
      overrides: { extraAnswerKey: "answer_q999" },
      error: "Exercise answers were incomplete or malformed.",
    },
    {
      label: "unknown canonical exercises",
      overrides: { exerciseId: "grammar.exercise.unknown" },
      error: "Invalid exercise submission.",
    },
    {
      label: "mismatched lesson slugs",
      overrides: { lessonSlug: "lesson-2" },
      error: "Invalid exercise submission.",
    },
    {
      label: "invalid submission intent tokens",
      overrides: { submissionIntentId: "short" },
      error: "Invalid exercise submission.",
    },
    {
      label: "answers exceeding 500 characters",
      overrides: { answers: { q1: "x".repeat(501) } },
      error: "Each answer must be between 1 and 500 characters.",
    },
  ])("rejects exercise payloads with $label", async ({ error, overrides }) => {
    const { insertMock, submitExercise } = await loadExercisesModule();

    await expect(
      submitExercise(null, createExerciseFormData(overrides)),
    ).resolves.toEqual({ success: false, error });

    expect(insertMock).not.toHaveBeenCalled();
  });

  it("returns success without inserting when a matching recent submission already exists", async () => {
    const {
      consumeRateLimitMock,
      insertMock,
      queueLoggedOwnerAlertEmailMock,
      revalidatePathMock,
      submitExercise,
    } = await loadExercisesModule({ recentDuplicate: true });

    await expect(
      submitExercise(null, createExerciseFormData()),
    ).resolves.toEqual({ success: true });

    expect(consumeRateLimitMock).not.toHaveBeenCalled();
    expect(insertMock).not.toHaveBeenCalled();
    expect(queueLoggedOwnerAlertEmailMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/en/grammar/lesson-1");
  });

  it("stores canonical prompts and submission metadata, then alerts the owner", async () => {
    const {
      insertMock,
      queueLoggedOwnerAlertEmailMock,
      revalidatePathMock,
      submitExercise,
    } = await loadExercisesModule();

    await expect(
      submitExercise(
        null,
        createExerciseFormData({ answers: { q1: "  normalized answer  " } }),
      ),
    ).resolves.toEqual({ success: true });

    expect(insertMock).toHaveBeenCalledWith([
      expect.objectContaining({
        answers: expect.arrayContaining([
          expect.objectContaining({
            answer: "normalized answer",
            prompt: "She is my daughter.",
            question_id: "q1",
          }),
        ]),
        exercise_id: "grammar.exercise.lesson01.001",
        lesson_slug: "lesson-1",
        status: "pending",
        submission_intent_id: "intent_grammar_exercise_submission_123",
        submitted_language: "en",
        submitted_text: expect.stringContaining(
          "Question: She is my daughter.\nAnswer: normalized answer",
        ),
        user_id: "user_123",
      }),
    ]);
    expect(queueLoggedOwnerAlertEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        aggregateId: "submission_123",
        aggregateType: "submission",
        eventType: "exercise_submission_received",
        subject: "Coptic Compass exercise submission: lesson 1",
        text: expect.stringContaining("Student: student@example.com"),
      }),
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/grammar/lesson-1");
    expect(revalidatePathMock).toHaveBeenCalledWith("/en/grammar/lesson-1");
    expect(revalidatePathMock).toHaveBeenCalledWith("/nl/grammar/lesson-1");
  });

  it("returns success even if the owner alert email fails after the submission is stored", async () => {
    const { insertMock, queueLoggedOwnerAlertEmailMock, submitExercise } =
      await loadExercisesModule({
        sendOwnerAlertResult: {
          success: false,
          error: "Owner inbox unavailable",
        },
      });

    await expect(
      submitExercise(null, createExerciseFormData()),
    ).resolves.toEqual({ success: true });

    expect(insertMock).toHaveBeenCalledOnce();
    expect(queueLoggedOwnerAlertEmailMock).toHaveBeenCalledOnce();
  });

  it("treats a duplicate submission intent as an already-stored success", async () => {
    const {
      insertMock,
      queueLoggedOwnerAlertEmailMock,
      revalidatePathMock,
      submitExercise,
    } = await loadExercisesModule({
      insertError: {
        code: "23505",
        message: "duplicate key value violates unique constraint",
      },
    });

    await expect(
      submitExercise(null, createExerciseFormData()),
    ).resolves.toEqual({ success: true });

    expect(insertMock).toHaveBeenCalledOnce();
    expect(queueLoggedOwnerAlertEmailMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/en/grammar/lesson-1");
  });

  it("returns a permission-specific message when the database denies submission", async () => {
    const { submitExercise } = await loadExercisesModule({
      insertError: { code: "42501", message: "permission denied" },
    });

    await expect(
      submitExercise(null, createExerciseFormData()),
    ).resolves.toEqual({
      success: false,
      error: "Your account does not have permission to submit exercises yet.",
    });
  });

  it("localizes exercise validation and rate-limit errors in Dutch", async () => {
    const { submitExercise } = await loadExercisesModule({
      rateLimitOk: false,
    });

    await expect(
      submitExercise(
        null,
        createExerciseFormData({
          exerciseLanguage: "nl",
          answers: { q1: "" },
        }),
      ),
    ).resolves.toEqual({
      success: false,
      error: "Elk antwoord moet tussen 1 en 500 tekens bevatten.",
    });

    await expect(
      submitExercise(null, createExerciseFormData({ exerciseLanguage: "nl" })),
    ).resolves.toEqual({
      success: false,
      error:
        "Er zijn te veel inzendingen ontvangen voor deze les. Wacht even en probeer het opnieuw.",
    });
  });
});
