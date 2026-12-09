type ExerciseFormState =
  | { draftAnswers: Record<string, string>; phase: "anonymous" }
  | { draftAnswers: Record<string, string>; phase: "auth_unavailable" }
  | { draftAnswers: Record<string, string>; phase: "checking_auth" }
  | {
      draftAnswers: Record<string, string>;
      error: string | null;
      phase: "editing";
      submissionIntentId: string;
      userId: string;
    }
  | {
      draftAnswers: Record<string, string>;
      phase: "submitted";
      userId: string;
    };

type ExerciseFormEvent =
  | {
      questionId: string;
      type: "ANSWER_CHANGED";
      value: string;
    }
  | { type: "AUTH_CLIENT_UNAVAILABLE" }
  | {
      submissionIntentId?: string;
      type: "AUTH_RESOLVED";
      userId: string | null;
    }
  | {
      error?: string;
      success?: boolean;
      type: "SUBMISSION_RESULT_RECEIVED";
    };

export function createInitialExerciseFormState(
  authAvailable: boolean,
): ExerciseFormState {
  return {
    draftAnswers: {},
    phase: authAvailable ? "checking_auth" : "auth_unavailable",
  };
}

export function reduceExerciseFormState(
  state: ExerciseFormState,
  event: ExerciseFormEvent,
): ExerciseFormState {
  switch (event.type) {
    case "AUTH_CLIENT_UNAVAILABLE":
      return {
        draftAnswers: state.draftAnswers,
        phase: "auth_unavailable",
      };

    case "AUTH_RESOLVED": {
      if (!event.userId) {
        return {
          draftAnswers: state.draftAnswers,
          phase: "anonymous",
        };
      }

      if (state.phase === "submitted" && state.userId === event.userId) {
        return state;
      }

      const existingIntentId =
        state.phase === "editing" && state.userId === event.userId
          ? state.submissionIntentId
          : "";

      return {
        draftAnswers: state.draftAnswers,
        error: state.phase === "editing" ? state.error : null,
        phase: "editing",
        submissionIntentId: event.submissionIntentId || existingIntentId,
        userId: event.userId,
      };
    }

    case "ANSWER_CHANGED": {
      const nextDraftAnswers = {
        ...state.draftAnswers,
        [event.questionId]: event.value,
      };

      if (state.phase === "editing") {
        return {
          ...state,
          draftAnswers: nextDraftAnswers,
          error: null,
        };
      }

      return {
        ...state,
        draftAnswers: nextDraftAnswers,
      };
    }

    case "SUBMISSION_RESULT_RECEIVED": {
      if (state.phase !== "editing") {
        return state;
      }

      if (event.success) {
        return {
          draftAnswers: state.draftAnswers,
          phase: "submitted",
          userId: state.userId,
        };
      }

      return {
        ...state,
        error: event.error ?? null,
      };
    }
  }
}
