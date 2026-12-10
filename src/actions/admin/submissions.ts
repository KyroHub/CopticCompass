import "server-only";

import { createHash } from "node:crypto";

import type { SubmissionUpdate } from "@/features/submissions/types";
import { formatLessonSlug } from "@/features/submissions/utils";
import { queueLoggedNotificationEmail } from "@/lib/notifications/events";
import {
  revalidateAdminPaths,
  revalidateDashboardPaths,
  revalidateGrammarLessonPaths,
} from "@/lib/server/revalidation";
import {
  getFormLanguage,
  getFormString,
  hasLengthInRange,
  isUuid,
  normalizeMultiline,
  normalizeWhitespace,
  parseBoundedInteger,
} from "@/lib/validation";
import type { Language } from "@/types/i18n";

import { getValidatedAdminContext } from "./shared";

import type { SubmissionAdminMutationState } from "./states";

type AdminSupabaseClient = NonNullable<
  Awaited<ReturnType<typeof getValidatedAdminContext>>
>["supabase"];

type SubmissionReviewNotificationContext = {
  payload: {
    exercise_id: string | null;
    lesson_slug: string;
    rating: number;
    reviewed_by: string;
    user_id: string;
  };
  studentEmail: string;
  subject: string;
  text: string;
  userId: string;
};

const SUBMISSION_ADMIN_COPY: Record<
  Language,
  {
    deleteError: string;
    deleteInvalid: string;
    deleteSaved: string;
    feedbackError: string;
    feedbackInvalid: string;
    feedbackSaved: string;
    unauthorized: string;
  }
> = {
  en: {
    deleteError: "Could not remove this submission right now.",
    deleteInvalid: "Invalid submission removal request.",
    deleteSaved: "Submission removed.",
    feedbackError: "Could not save feedback right now.",
    feedbackInvalid: "Please provide a valid score (1-5) and instructor notes.",
    feedbackSaved: "Feedback saved and student notified.",
    unauthorized: "Instructor authorization is required.",
  },
  nl: {
    deleteError: "Deze inzending kon nu niet worden verwijderd.",
    deleteInvalid: "Ongeldig verzoek om deze inzending te verwijderen.",
    deleteSaved: "Inzending verwijderd.",
    feedbackError: "De feedback kon nu niet worden opgeslagen.",
    feedbackInvalid: "Geef een geldige score (1-5) en docentnotities op.",
    feedbackSaved: "Feedback opgeslagen en student op de hoogte gebracht.",
    unauthorized: "Docentautorisatie is vereist.",
  },
};

function buildSubmissionReviewDedupeKey(
  submissionId: string,
  rating: number,
  feedback: string,
): string {
  const digest = createHash("sha256")
    .update(`${submissionId}:${rating}:${feedback}`)
    .digest("hex")
    .slice(0, 24);
  return `submission_reviewed:${submissionId}:${digest}`;
}

/**
 * Builds the localized student email sent after an exercise submission has
 * been reviewed, including the final rating and reviewer feedback.
 */
function buildSubmissionReviewNotification(options: {
  exerciseId: string | null;
  feedback: string;
  fullName: string | null;
  language: Language;
  lessonLabel: string;
  rating: number;
}) {
  const greetingName = options.fullName?.trim();
  let greetingLine = options.language === "nl" ? "Hallo," : "Hello,";

  if (greetingName) {
    greetingLine =
      options.language === "nl"
        ? `Hallo ${greetingName},`
        : `Hello ${greetingName},`;
  }

  const exerciseLine = options.exerciseId
    ? [
        options.language === "nl"
          ? `Oefening: ${options.exerciseId}`
          : `Exercise: ${options.exerciseId}`,
      ]
    : [];
  const text =
    options.language === "nl"
      ? [
          greetingLine,
          "",
          `Uw oefening voor ${options.lessonLabel} is nagekeken.`,
          `Score: ${options.rating}/5`,
          ...exerciseLine,
          "",
          "Feedback:",
          options.feedback,
          "",
          "U kunt de volledige feedback ook in uw dashboard bekijken.",
        ].join("\n")
      : [
          greetingLine,
          "",
          `Your exercise submission for ${options.lessonLabel} has been reviewed.`,
          `Rating: ${options.rating}/5`,
          ...exerciseLine,
          "",
          "Feedback:",
          options.feedback,
          "",
          "You can also review the full feedback in your dashboard.",
        ].join("\n");

  return {
    subject:
      options.language === "nl"
        ? `Uw Coptic Compass-feedback is beschikbaar voor ${options.lessonLabel}`
        : `Your Coptic Compass feedback is ready for ${options.lessonLabel}`,
    text,
  };
}

/**
 * Loads the submission and student profile data needed to notify the student
 * after review. Missing or soft-deleted data short-circuits notification
 * without blocking the persisted review outcome.
 */
async function loadSubmissionReviewNotificationContext(options: {
  feedback: string;
  rating: number;
  reviewerId: string;
  submissionId: string;
  supabase: AdminSupabaseClient;
}): Promise<SubmissionReviewNotificationContext | null> {
  const { data: submission, error: submissionError } = await options.supabase
    .from("submissions")
    .select("exercise_id, lesson_slug, rating, submitted_language, user_id")
    .eq("id", options.submissionId)
    .is("deleted_at", null)
    .maybeSingle();

  if (submissionError || !submission) {
    console.error("Error loading submission review notification context:", {
      submissionId: options.submissionId,
      submissionError,
    });
    return null;
  }

  const { data: studentProfile, error: studentProfileError } =
    await options.supabase
      .from("profiles")
      .select("email, full_name")
      .eq("id", submission.user_id)
      .maybeSingle();

  if (studentProfileError || !studentProfile?.email) {
    console.error(
      "Error loading student notification recipient for reviewed submission:",
      {
        submissionId: options.submissionId,
        studentProfileError,
        userId: submission.user_id,
      },
    );
    return null;
  }

  const language: Language =
    submission.submitted_language === "nl" ? "nl" : "en";
  const lessonLabel = formatLessonSlug(submission.lesson_slug);
  const resolvedRating = submission.rating ?? options.rating;
  const reviewNotification = buildSubmissionReviewNotification({
    exerciseId: submission.exercise_id,
    feedback: options.feedback,
    fullName: studentProfile.full_name,
    language,
    lessonLabel,
    rating: resolvedRating,
  });

  return {
    payload: {
      exercise_id: submission.exercise_id,
      lesson_slug: submission.lesson_slug,
      rating: resolvedRating,
      reviewed_by: options.reviewerId,
      user_id: submission.user_id,
    },
    studentEmail: studentProfile.email,
    subject: reviewNotification.subject,
    text: reviewNotification.text,
    userId: submission.user_id,
  };
}

async function notifyStudentOfReviewedSubmission(options: {
  feedback: string;
  rating: number;
  reviewerId: string;
  submissionId: string;
  supabase: AdminSupabaseClient;
}): Promise<void> {
  const notificationContext =
    await loadSubmissionReviewNotificationContext(options);
  if (!notificationContext) {
    return;
  }

  revalidateGrammarLessonPaths(notificationContext.payload.lesson_slug);

  const notificationResult = await queueLoggedNotificationEmail({
    aggregateId: options.submissionId,
    aggregateType: "submission",
    dedupeKey: buildSubmissionReviewDedupeKey(
      options.submissionId,
      options.rating,
      options.feedback,
    ),
    eventType: "submission_reviewed",
    payload: notificationContext.payload,
    to: notificationContext.studentEmail,
    subject: notificationContext.subject,
    text: notificationContext.text,
  });

  if (!notificationResult.success) {
    console.error(
      "Failed to send reviewed submission notification to student",
      {
        error: notificationResult.error,
        submissionId: options.submissionId,
        userId: notificationContext.userId,
      },
    );
  }
}

async function executeSubmitFeedback(
  formData: FormData,
): Promise<SubmissionAdminMutationState> {
  const language = getFormLanguage(formData);
  const copy = SUBMISSION_ADMIN_COPY[language];
  const adminContext = await getValidatedAdminContext();
  if (!adminContext) {
    console.warn(
      "Admin feedback submission skipped because Supabase is not configured.",
    );
    return { success: false, error: copy.unauthorized };
  }

  const { supabase, user } = adminContext;
  const submissionId = normalizeWhitespace(
    getFormString(formData, "submission_id"),
  );
  const rating = parseBoundedInteger(
    normalizeWhitespace(getFormString(formData, "rating")),
    { min: 1, max: 5 },
  );
  const feedback = normalizeMultiline(getFormString(formData, "feedback"));

  if (
    !isUuid(submissionId) ||
    rating === null ||
    !hasLengthInRange(feedback, { min: 1, max: 5000 })
  ) {
    console.warn("Rejected invalid admin feedback submission", {
      userId: user.id,
      submissionId,
      rating,
      feedbackLength: feedback.length,
    });
    return { success: false, error: copy.feedbackInvalid };
  }

  const updates: SubmissionUpdate = {
    status: "reviewed",
    rating,
    feedback_text: feedback,
    reviewed_at: new Date().toISOString(),
    reviewed_by: user.id,
  };

  const { error } = await supabase
    .from("submissions")
    .update(updates)
    .eq("id", submissionId)
    .is("deleted_at", null);

  if (error) {
    console.error("Error submitting feedback:", error);
    return { success: false, error: copy.feedbackError };
  }

  revalidateAdminPaths();
  revalidateDashboardPaths();
  await notifyStudentOfReviewedSubmission({
    feedback,
    rating,
    reviewerId: user.id,
    submissionId,
    supabase,
  });

  return { success: true, message: copy.feedbackSaved };
}

async function executeDeleteSubmission(
  formData: FormData,
): Promise<SubmissionAdminMutationState> {
  const language = getFormLanguage(formData);
  const copy = SUBMISSION_ADMIN_COPY[language];
  const adminContext = await getValidatedAdminContext();
  if (!adminContext) {
    console.warn(
      "Admin submission deletion skipped because Supabase is not configured.",
    );
    return { success: false, error: copy.unauthorized };
  }

  const { supabase, user } = adminContext;
  const submissionId = normalizeWhitespace(
    getFormString(formData, "submission_id"),
  );
  const lessonSlug = normalizeWhitespace(
    getFormString(formData, "lesson_slug"),
  );
  const deletionReason = normalizeWhitespace(
    getFormString(formData, "deletion_reason"),
  );

  if (
    !isUuid(submissionId) ||
    !hasLengthInRange(deletionReason, { min: 3, max: 120 })
  ) {
    console.warn("Rejected invalid admin submission deletion payload", {
      userId: user.id,
      submissionId,
      deletionReason,
    });
    return { success: false, error: copy.deleteInvalid };
  }

  const updates: SubmissionUpdate = {
    deleted_at: new Date().toISOString(),
    deleted_by: user.id,
    deletion_reason: deletionReason,
  };

  const { error } = await supabase
    .from("submissions")
    .update(updates)
    .eq("id", submissionId)
    .is("deleted_at", null);

  if (error) {
    console.error("Error soft deleting submission:", error);
    return { success: false, error: copy.deleteError };
  }

  revalidateAdminPaths();
  if (lessonSlug.length > 0) {
    revalidateGrammarLessonPaths(lessonSlug);
  }
  revalidateDashboardPaths();

  return { success: true, message: copy.deleteSaved };
}

/**
 * Persists an admin review on a submission, updates dashboard/admin views, and
 * then sends a best-effort review notification to the student.
 */
export async function submitFeedback(
  _prevState: SubmissionAdminMutationState | null,
  formData: FormData,
): Promise<SubmissionAdminMutationState> {
  return executeSubmitFeedback(formData);
}

/**
 * Soft-deletes a submission for admin workflows while keeping the record in
 * storage for audit history and related dashboard reporting.
 */
export async function deleteSubmission(
  _prevState: SubmissionAdminMutationState | null,
  formData: FormData,
): Promise<SubmissionAdminMutationState> {
  return executeDeleteSubmission(formData);
}
