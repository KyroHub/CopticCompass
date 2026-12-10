"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useReducer } from "react";

import { submitExercise } from "@/actions/exercises";
import { AuthGateNotice } from "@/components/AuthGateNotice";
import { buttonClassName } from "@/components/Button";
import { useLanguage } from "@/components/LanguageProvider";
import { SkeletonBlock } from "@/components/SkeletonBlock";
import { StatusNotice } from "@/components/StatusNotice";
import {
  createInitialExerciseFormState,
  reduceExerciseFormState,
} from "@/features/grammar/lib/exerciseFormState";
import { getDashboardPath } from "@/lib/locale";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/client";
import { loadBrowserUser } from "@/lib/supabase/clientAuth";
import type { Language } from "@/types/i18n";

type ExerciseFormQuestion = {
  id: string;
  prompt: string;
  minLength?: number;
  maxLength?: number;
};

function createSubmissionIntentId(
  userId: string,
  lessonSlug: string,
  exerciseId: string,
) {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${userId}:${exerciseId}:${lessonSlug}:${Date.now().toString(36)}:${Math.random()
      .toString(36)
      .slice(2, 12)}`
  );
}

export function ExerciseForm({
  lessonSlug,
  exerciseId,
  language,
  questions,
}: {
  lessonSlug: string;
  exerciseId: string;
  language: Language;
  questions: ExerciseFormQuestion[];
}) {
  const { t } = useLanguage();
  const authAvailable = hasSupabaseEnv();
  const [formState, dispatch] = useReducer(
    reduceExerciseFormState,
    authAvailable,
    createInitialExerciseFormState,
  );
  const [actionState, formAction, isPending] = useActionState(
    submitExercise,
    null,
  );

  useEffect(() => {
    if (!authAvailable) {
      dispatch({ type: "AUTH_CLIENT_UNAVAILABLE" });
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      dispatch({ type: "AUTH_CLIENT_UNAVAILABLE" });
      return;
    }

    let isMounted = true;

    void loadBrowserUser(supabase)
      .then((nextUser) => {
        if (!isMounted) {
          return;
        }

        const nextUserId = nextUser?.id ?? null;
        dispatch({
          type: "AUTH_RESOLVED",
          userId: nextUserId,
          submissionIntentId: nextUserId
            ? createSubmissionIntentId(nextUserId, lessonSlug, exerciseId)
            : undefined,
        });
      })
      .catch(() => {
        if (!isMounted) {
          return;
        }

        dispatch({ type: "AUTH_RESOLVED", userId: null });
      });

    return () => {
      isMounted = false;
    };
  }, [authAvailable, exerciseId, lessonSlug]);

  useEffect(() => {
    if (!actionState) {
      return;
    }

    dispatch({
      type: "SUBMISSION_RESULT_RECEIVED",
      success: actionState.success,
      error: actionState.error,
    });
  }, [actionState]);

  if (formState.phase === "checking_auth") {
    return <SkeletonBlock className="mt-6 h-20" />;
  }

  if (formState.phase === "auth_unavailable") {
    return (
      <StatusNotice tone="default" size="comfortable" className="mt-6">
        <p className="mb-4">{t("exercise.authUnavailable")}</p>
      </StatusNotice>
    );
  }

  if (formState.phase === "anonymous") {
    return (
      <AuthGateNotice
        actionClassName="px-6"
        actionLabel={t("exercise.loginCta")}
        className="mt-6"
        size="comfortable"
        tone="info"
      >
        {t("exercise.loginPrompt")}
      </AuthGateNotice>
    );
  }

  if (formState.phase === "submitted" || actionState?.success) {
    return (
      <StatusNotice
        tone="success"
        size="comfortable"
        className="mt-6"
        title={t("exercise.submittedTitle")}
        actions={
          <Link
            href={getDashboardPath(language)}
            className={buttonClassName({
              className: "px-6",
              variant: "primary",
            })}
          >
            {t("exercise.viewDashboard")}
          </Link>
        }
      >
        <p className="font-sans">{t("exercise.submittedBody")}</p>
      </StatusNotice>
    );
  }

  const submissionIntentId = formState.submissionIntentId;
  let submitLabel = t("exercise.submit");
  if (isPending) {
    submitLabel = t("exercise.submitting");
  } else if (!submissionIntentId) {
    submitLabel = t("exercise.preparingSubmission");
  }

  return (
    <form action={formAction} className="mt-6 space-y-8">
      <input type="hidden" name="lessonSlug" value={lessonSlug} />
      <input type="hidden" name="exerciseId" value={exerciseId} />
      <input type="hidden" name="exerciseLanguage" value={language} />
      <input
        type="hidden"
        name="submissionIntentId"
        value={submissionIntentId}
      />
      {questions.map((question, idx) => {
        const inputId = `${exerciseId}-answer-${question.id}`;
        const draftValue = formState.draftAnswers[question.id] ?? "";

        return (
          <div
            key={question.id}
            className="space-y-3 rounded-lg border border-line bg-elevated/70 p-5"
          >
            <label
              htmlFor={inputId}
              className="block text-lg font-medium leading-8 text-ink"
            >
              <span className="mr-2 inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-coptic-soft px-2 text-sm font-semibold tabular-nums text-coptic">
                {idx + 1}
              </span>
              {question.prompt}
            </label>
            <input
              id={inputId}
              type="text"
              name={`answer_${question.id}`}
              value={draftValue}
              onChange={(event) =>
                dispatch({
                  type: "ANSWER_CHANGED",
                  questionId: question.id,
                  value: event.target.value,
                })
              }
              className="input-base h-auto py-4 px-5 font-coptic text-xl"
              placeholder={t("exercise.answerPlaceholder")}
              autoComplete="off"
              minLength={question.minLength}
              maxLength={question.maxLength}
              required
            />
          </div>
        );
      })}
      <div className="pt-4">
        <button
          type="submit"
          disabled={isPending || !submissionIntentId}
          className={buttonClassName({ className: "w-full px-8 sm:w-auto" })}
        >
          {submitLabel}
          <ArrowRight size={20} />
        </button>
      </div>

      {formState.error && (
        <StatusNotice tone="error" className="mt-4">
          {formState.error}
        </StatusNotice>
      )}
    </form>
  );
}
