"use client";

import { useActionState } from "react";

import { submitFeedback } from "@/actions/admin";
import { Button } from "@/components/Button";
import { FormField, FormLabel } from "@/components/FormField";
import { useLanguage } from "@/components/LanguageProvider";
import { StatusNotice } from "@/components/StatusNotice";
import type { SubmissionRow } from "@/features/submissions/types";

type SubmissionReviewFormProps = {
  submission: SubmissionRow;
};

const submissionReviewFormCopy = {
  en: {
    feedbackLabel: "Instructor Notes / Corrections:",
    feedbackPlaceholder: "Type your notes for the student...",
    saveUpdated: "Save Updated Feedback",
    saving: "Saving feedback...",
    scoreLabel: "Score (1-5):",
    submit: "Mark Reviewed & Send Feedback",
    title: "Evaluate Translation",
  },
  nl: {
    feedbackLabel: "Docentnotities / correcties:",
    feedbackPlaceholder: "Typ uw notities voor de student...",
    saveUpdated: "Bijgewerkte feedback opslaan",
    saving: "Feedback opslaan...",
    scoreLabel: "Score (1-5):",
    submit: "Als beoordeeld markeren en feedback sturen",
    title: "Vertaling beoordelen",
  },
} as const;

export function SubmissionReviewForm({
  submission,
}: SubmissionReviewFormProps) {
  const { language } = useLanguage();
  const copy = submissionReviewFormCopy[language];
  const [state, formAction, isPending] = useActionState(submitFeedback, null);
  const ratingInputId = `submission-rating-${submission.id}`;
  const feedbackInputId = `submission-feedback-${submission.id}`;
  let submitLabel: string =
    submission.status === "reviewed" ? copy.saveUpdated : copy.submit;
  if (isPending) {
    submitLabel = copy.saving;
  }

  return (
    <form
      action={formAction}
      className="space-y-6 rounded-lg border border-line bg-elevated/60 p-6"
    >
      <input type="hidden" name="submission_id" value={submission.id} />
      <input type="hidden" name="locale" value={language} />
      <h4 className="font-bold text-ink">{copy.title}</h4>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <FormLabel htmlFor={ratingInputId}>{copy.scoreLabel}</FormLabel>
        <input
          id={ratingInputId}
          type="number"
          name="rating"
          min="1"
          max="5"
          defaultValue={submission.rating ?? 5}
          required
          className="input-base h-auto w-24 px-4 py-2 text-center font-bold"
        />
      </div>

      <FormField htmlFor={feedbackInputId} label={copy.feedbackLabel}>
        <textarea
          id={feedbackInputId}
          name="feedback"
          rows={4}
          defaultValue={submission.feedback_text ?? ""}
          className="textarea-base min-h-0 resize-y px-5 py-4"
          placeholder={copy.feedbackPlaceholder}
          required
        />
      </FormField>

      <Button
        type="submit"
        disabled={isPending}
        fullWidth
        className="sm:w-auto"
        size="lg"
      >
        {submitLabel}
      </Button>

      {state?.error ? (
        <StatusNotice tone="error" align="left">
          {state.error}
        </StatusNotice>
      ) : null}
      {state?.success && state.message ? (
        <StatusNotice tone="success" align="left">
          {state.message}
        </StatusNotice>
      ) : null}
    </form>
  );
}
