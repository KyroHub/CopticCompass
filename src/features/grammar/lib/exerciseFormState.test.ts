import { describe, expect, it } from "vitest";

import {
  createInitialExerciseFormState,
  reduceExerciseFormState,
} from "./exerciseFormState";

describe("exerciseFormState reducer", () => {
  it("transitions out of checking_auth when Supabase client is unavailable instead of hanging", () => {
    const initial = createInitialExerciseFormState(true);
    expect(initial.phase).toBe("checking_auth");

    const unavailable = reduceExerciseFormState(initial, {
      type: "AUTH_CLIENT_UNAVAILABLE",
    });
    expect(unavailable.phase).toBe("auth_unavailable");
  });

  it("preserves typed Coptic draftAnswers and submissionIntentId across server errors and clears error on input", () => {
    let state = reduceExerciseFormState(createInitialExerciseFormState(true), {
      type: "AUTH_RESOLVED",
      userId: "student-1",
      submissionIntentId: "intent-abc-1234567890",
    });

    state = reduceExerciseFormState(state, {
      type: "ANSWER_CHANGED",
      questionId: "q1",
      value: "ⳳⲉⲛ ⲟⲩⲙⲉⲑⲙⲏⲓ",
    });

    state = reduceExerciseFormState(state, {
      type: "SUBMISSION_RESULT_RECEIVED",
      success: false,
      error: "Too many submissions were received for this lesson.",
    });

    expect(state).toEqual({
      phase: "editing",
      userId: "student-1",
      submissionIntentId: "intent-abc-1234567890",
      draftAnswers: { q1: "ⳳⲉⲛ ⲟⲩⲙⲉⲑⲙⲏⲓ" },
      error: "Too many submissions were received for this lesson.",
    });

    state = reduceExerciseFormState(state, {
      type: "ANSWER_CHANGED",
      questionId: "q2",
      value: "ⲡⲓⲣⲱⲙⲓ",
    });

    expect(state).toMatchObject({
      phase: "editing",
      draftAnswers: {
        q1: "ⳳⲉⲛ ⲟⲩⲙⲉⲑⲙⲏⲓ",
        q2: "ⲡⲓⲣⲱⲙⲓ",
      },
      error: null,
    });

    state = reduceExerciseFormState(state, {
      type: "SUBMISSION_RESULT_RECEIVED",
      success: true,
    });

    expect(state.phase).toBe("submitted");
  });
});
