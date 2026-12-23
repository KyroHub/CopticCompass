import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createAdminFormData,
  createContactMessageAdminFormData,
  createEntryReportAdminFormData,
  createSubmissionDeletionFormData,
  loadAdminModule,
} from "./admin.test-helpers";

describe("admin moderation actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    { label: "Supabase is unavailable", options: { hasEnv: false } },
    { label: "the caller is not an admin", options: { isAdmin: false } },
  ])("blocks admin feedback when $label", async ({ options }) => {
    const { getAdminServerContextMock, submissionUpdateMock, submitFeedback } =
      await loadAdminModule(options);

    await expect(submitFeedback(null, createAdminFormData())).resolves.toEqual({
      success: false,
      error: "Instructor authorization is required.",
    });

    if (options.hasEnv === false) {
      expect(getAdminServerContextMock).not.toHaveBeenCalled();
    }
    expect(submissionUpdateMock).not.toHaveBeenCalled();
  });

  it("rejects invalid admin feedback payloads before updating submissions", async () => {
    const { submitFeedback, submissionUpdateMock } = await loadAdminModule();

    await expect(
      submitFeedback(
        null,
        createAdminFormData({
          feedback: "",
          rating: "9",
          submission_id: "bad-id",
        }),
      ),
    ).resolves.toEqual({
      success: false,
      error: "Please provide a valid score (1-5) and instructor notes.",
    });

    expect(submissionUpdateMock).not.toHaveBeenCalled();
  });

  it("updates submissions, stores review metadata, and emails the student", async () => {
    const {
      queueLoggedNotificationEmailMock,
      revalidatePathMock,
      submissionUpdateEqMock,
      submissionUpdateIsMock,
      submissionUpdateMock,
      submitFeedback,
    } = await loadAdminModule();

    await expect(submitFeedback(null, createAdminFormData())).resolves.toEqual({
      success: true,
      message: "Feedback saved and student notified.",
    });

    expect(submissionUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        feedback_text: "Well done.",
        rating: 5,
        reviewed_at: expect.any(String),
        reviewed_by: "admin_123",
        status: "reviewed",
      }),
    );
    expect(submissionUpdateEqMock).toHaveBeenCalledWith(
      "id",
      "11111111-1111-4111-8111-111111111111",
    );
    expect(submissionUpdateIsMock).toHaveBeenCalledWith("deleted_at", null);
    expect(queueLoggedNotificationEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        aggregateId: "11111111-1111-4111-8111-111111111111",
        aggregateType: "submission",
        dedupeKey: expect.stringMatching(
          /^submission_reviewed:11111111-1111-4111-8111-111111111111:[0-9a-f]{24}$/,
        ),
        eventType: "submission_reviewed",
        subject: "Your Coptic Compass feedback is ready for lesson 1",
        text: expect.stringContaining("Well done."),
        to: "student@example.com",
      }),
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin");
    expect(revalidatePathMock).toHaveBeenCalledWith("/en/grammar/lesson-1");
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard");
  });

  it("still completes when the student review email cannot be sent", async () => {
    const { queueLoggedNotificationEmailMock, submitFeedback } =
      await loadAdminModule({
        feedbackNotificationResult: {
          success: false,
          error: "Provider unavailable",
        },
      });

    await expect(submitFeedback(null, createAdminFormData())).resolves.toEqual({
      success: true,
      message: "Feedback saved and student notified.",
    });

    expect(queueLoggedNotificationEmailMock).toHaveBeenCalledOnce();
  });

  it("soft deletes duplicate submissions and revalidates instructor and student views", async () => {
    const {
      deleteSubmission,
      dispatchLoggedNotificationEmailMock,
      revalidatePathMock,
      submissionUpdateEqMock,
      submissionUpdateIsMock,
      submissionUpdateMock,
    } = await loadAdminModule();

    await expect(
      deleteSubmission(null, createSubmissionDeletionFormData()),
    ).resolves.toEqual({
      success: true,
      message: "Submission removed.",
    });

    expect(submissionUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        deleted_at: expect.any(String),
        deleted_by: "admin_123",
        deletion_reason: "duplicate_submission",
      }),
    );
    expect(submissionUpdateEqMock).toHaveBeenCalledWith(
      "id",
      "11111111-1111-4111-8111-111111111111",
    );
    expect(submissionUpdateIsMock).toHaveBeenCalledWith("deleted_at", null);
    expect(dispatchLoggedNotificationEmailMock).not.toHaveBeenCalled();
    for (const path of [
      "/admin",
      "/en/admin",
      "/nl/admin",
      "/grammar/lesson-1",
      "/en/grammar/lesson-1",
      "/nl/grammar/lesson-1",
      "/dashboard",
      "/en/dashboard",
      "/nl/dashboard",
    ]) {
      expect(revalidatePathMock).toHaveBeenCalledWith(path);
    }
  });

  it("rejects invalid submission deletion payloads before updating submissions", async () => {
    const { deleteSubmission, submissionUpdateMock } = await loadAdminModule();

    await expect(
      deleteSubmission(
        null,
        createSubmissionDeletionFormData({
          deletion_reason: "x",
          submission_id: "bad-id",
        }),
      ),
    ).resolves.toEqual({
      success: false,
      error: "Invalid submission removal request.",
    });

    expect(submissionUpdateMock).not.toHaveBeenCalled();
  });

  it.each([
    {
      kind: "entry report" as const,
      formData: createEntryReportAdminFormData({
        report_id: "bad-id",
        status: "not-a-status",
      }),
    },
    {
      kind: "contact message" as const,
      formData: createContactMessageAdminFormData({
        contact_message_id: "bad-id",
        status: "not-a-status",
      }),
    },
  ])(
    "rejects invalid $kind review payloads before updating records",
    async ({ formData, kind }) => {
      const mod = await loadAdminModule();
      const action =
        kind === "entry report"
          ? mod.updateEntryReportStatus
          : mod.updateContactMessageStatus;
      const updateEqMock =
        kind === "entry report"
          ? mod.reportUpdateEqMock
          : mod.contactUpdateEqMock;

      await expect(action(formData)).resolves.toBeUndefined();
      expect(updateEqMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      kind: "entry report" as const,
      expectedId: "22222222-2222-4222-8222-222222222222",
      formData: createEntryReportAdminFormData(),
    },
    {
      kind: "contact message" as const,
      expectedId: "33333333-3333-4333-8333-333333333333",
      formData: createContactMessageAdminFormData(),
    },
  ])(
    "updates $kind status and revalidates admin pages",
    async ({ expectedId, formData, kind }) => {
      const mod = await loadAdminModule();
      const action =
        kind === "entry report"
          ? mod.updateEntryReportStatus
          : mod.updateContactMessageStatus;
      const updateEqMock =
        kind === "entry report"
          ? mod.reportUpdateEqMock
          : mod.contactUpdateEqMock;

      await expect(action(formData)).resolves.toBeUndefined();
      expect(updateEqMock).toHaveBeenCalledWith("id", expectedId);
      expect(mod.revalidatePathMock).toHaveBeenCalledWith("/admin");
    },
  );
});
