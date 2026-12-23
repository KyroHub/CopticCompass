import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createInitialLearnerWorkspaceState,
  reduceLearnerWorkspaceState,
  shouldReloadLearnerForAuthChange,
} from "./grammarLearnerWorkspaceState";
import {
  createEmptyGrammarLessonLearnerRecords,
  getLessonCompletionTimestamp,
} from "./grammarLessonLearnerClient";

describe("grammarLearnerWorkspaceState reducer", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ignores background TOKEN_REFRESHED auth events when userId has not changed and preserves dirty note drafts", () => {
    let state = reduceLearnerWorkspaceState(
      createInitialLearnerWorkspaceState(true),
      {
        type: "LOAD_SUCCEEDED",
        userId: "user-1",
        errorMessage: null,
        records: {
          ...createEmptyGrammarLessonLearnerRecords(),
          lessonNote: {
            created_at: "2026-04-01T00:00:00Z",
            lesson_id: "lesson-1",
            lesson_slug: "lesson-1",
            note_text: "Initial saved note",
            updated_at: "2026-04-01T00:00:00Z",
            user_id: "user-1",
          },
        },
      },
    );

    expect(shouldReloadLearnerForAuthChange(state, "user-1")).toBe(false);
    expect(shouldReloadLearnerForAuthChange(state, "user-2")).toBe(true);

    state = reduceLearnerWorkspaceState(state, {
      type: "NOTE_DRAFT_CHANGED",
      value: "Unsaved student note in Coptic: ⲡⲓⲣⲱⲙⲓ",
    });

    state = reduceLearnerWorkspaceState(state, {
      type: "LOAD_SUCCEEDED",
      userId: "user-1",
      errorMessage: null,
      records: state.records,
    });

    expect(state.noteDraftText).toBe("Unsaved student note in Coptic: ⲡⲓⲣⲱⲙⲓ");
  });

  it("supports concurrent section completions, section removal, and scopes bookmark vs note errors independently", () => {
    let state = reduceLearnerWorkspaceState(
      createInitialLearnerWorkspaceState(true),
      {
        type: "LOAD_SUCCEEDED",
        userId: "user-1",
        errorMessage: null,
        records: createEmptyGrammarLessonLearnerRecords(),
      },
    );

    state = reduceLearnerWorkspaceState(state, {
      type: "SECTION_MUTATION_STARTED",
      sectionId: "sec-1",
    });
    state = reduceLearnerWorkspaceState(state, {
      type: "SECTION_MUTATION_STARTED",
      sectionId: "sec-2",
    });

    expect(state.pendingSectionIds).toEqual({
      "sec-1": true,
      "sec-2": true,
    });

    state = reduceLearnerWorkspaceState(state, {
      type: "SECTION_MUTATION_ROW_APPLIED",
      mode: "upsert",
      sectionId: "sec-1",
      row: {
        completed_at: "2026-04-01T00:00:00Z",
        lesson_id: "lesson-1",
        lesson_slug: "lesson-1",
        section_id: "sec-1",
        section_slug: "sec-1",
        user_id: "user-1",
      },
    });
    state = reduceLearnerWorkspaceState(state, {
      type: "SECTION_MUTATION_ROW_APPLIED",
      mode: "upsert",
      sectionId: "sec-2",
      row: {
        completed_at: "2026-04-01T00:00:01Z",
        lesson_id: "lesson-1",
        lesson_slug: "lesson-1",
        section_id: "sec-2",
        section_slug: "sec-2",
        user_id: "user-1",
      },
    });

    expect(
      state.records.sectionProgressRows.map((row) => row.section_id),
    ).toEqual(["sec-1", "sec-2"]);

    state = reduceLearnerWorkspaceState(state, {
      type: "SECTION_MUTATION_FINISHED",
      sectionId: "sec-1",
    });
    expect(state.pendingSectionIds).toEqual({ "sec-2": true });

    state = reduceLearnerWorkspaceState(state, {
      type: "SECTION_MUTATION_ROW_APPLIED",
      mode: "remove",
      sectionId: "sec-1",
    });
    expect(
      state.records.sectionProgressRows.map((row) => row.section_id),
    ).toEqual(["sec-2"]);

    state = reduceLearnerWorkspaceState(state, {
      type: "BOOKMARK_MUTATION_FAILED",
      errorMessage: "Could not update your bookmark right now.",
    });
    expect(state.progressError).toBe(
      "Could not update your bookmark right now.",
    );
    expect(state.noteError).toBeNull();

    state = reduceLearnerWorkspaceState(state, {
      type: "NOTE_MUTATION_FAILED",
      errorMessage: "Could not save your lesson note right now.",
    });
    expect(state.noteError).toBe("Could not save your lesson note right now.");
    expect(state.progressError).toBe(
      "Could not update your bookmark right now.",
    );
  });

  it("computes, preserves, and clears lesson completion timestamps", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-06-07T08:09:10.000Z"));

    expect(
      getLessonCompletionTimestamp({
        completedSections: 4,
        currentCompletedAt: null,
        totalSections: 4,
      }),
    ).toBe("2025-06-07T08:09:10.000Z");

    expect(
      getLessonCompletionTimestamp({
        completedSections: 3,
        currentCompletedAt: "2025-01-02T03:04:05.000Z",
        totalSections: 3,
      }),
    ).toBe("2025-01-02T03:04:05.000Z");

    expect(
      getLessonCompletionTimestamp({
        completedSections: 2,
        currentCompletedAt: "2025-01-02T03:04:05.000Z",
        totalSections: 3,
      }),
    ).toBeNull();
  });
});
