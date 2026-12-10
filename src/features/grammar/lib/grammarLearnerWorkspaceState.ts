import type {
  LessonBookmarkRow,
  LessonNoteRow,
  LessonProgressRow,
  SectionProgressRow,
} from "@/features/grammar/types";
import { normalizeMultiline } from "@/lib/validation";

import {
  createEmptyGrammarLessonLearnerRecords,
  removeSectionProgressRow,
  upsertSectionProgressRow,
  type GrammarLessonLearnerRecords,
} from "./grammarLessonLearnerClient";

export type GrammarLessonLearnerStatus =
  | "loading"
  | "ready"
  | "signed-out"
  | "unavailable";

export type LearnerWorkspaceState = {
  hasLoadedInitialAuth: boolean;
  isBookmarkPending: boolean;
  isNotePending: boolean;
  noteDraftText: string;
  noteError: string | null;
  pendingSectionIds: Record<string, true>;
  progressError: string | null;
  records: GrammarLessonLearnerRecords;
  status: GrammarLessonLearnerStatus;
  userId: string | null;
};

export type LearnerWorkspaceEvent =
  | { type: "AUTH_SIGNED_OUT" }
  | { type: "AUTH_UNAVAILABLE"; userId: string | null }
  | { errorMessage: string; type: "BOOKMARK_MUTATION_FAILED" }
  | { type: "BOOKMARK_MUTATION_STARTED" }
  | {
      bookmark: LessonBookmarkRow | null;
      type: "BOOKMARK_MUTATION_SUCCEEDED";
    }
  | {
      errorMessage: string | null;
      lessonProgress: LessonProgressRow | null;
      type: "LESSON_PROGRESS_SYNCED";
    }
  | { type: "LOAD_STARTED"; userId: string }
  | {
      errorMessage: string | null;
      records: GrammarLessonLearnerRecords;
      type: "LOAD_SUCCEEDED";
      userId: string;
    }
  | { type: "NOTE_DRAFT_CHANGED"; value: string }
  | { errorMessage: string; type: "NOTE_MUTATION_FAILED" }
  | { type: "NOTE_MUTATION_STARTED" }
  | {
      lessonNote: LessonNoteRow | null;
      noteText: string;
      type: "NOTE_MUTATION_SUCCEEDED";
    }
  | {
      errorMessage?: string | null;
      lessonProgress?: LessonProgressRow | null;
      sectionId: string;
      type: "SECTION_MUTATION_FINISHED";
    }
  | {
      mode: "remove";
      sectionId: string;
      type: "SECTION_MUTATION_ROW_APPLIED";
    }
  | {
      mode: "upsert";
      row: SectionProgressRow;
      sectionId: string;
      type: "SECTION_MUTATION_ROW_APPLIED";
    }
  | { sectionId: string; type: "SECTION_MUTATION_STARTED" };

export function createInitialLearnerWorkspaceState(
  supabaseAvailable: boolean,
): LearnerWorkspaceState {
  return {
    hasLoadedInitialAuth: false,
    isBookmarkPending: false,
    isNotePending: false,
    noteDraftText: "",
    noteError: null,
    pendingSectionIds: {},
    progressError: null,
    records: createEmptyGrammarLessonLearnerRecords(),
    status: supabaseAvailable ? "loading" : "unavailable",
    userId: null,
  };
}

export function shouldReloadLearnerForAuthChange(
  state: Pick<LearnerWorkspaceState, "hasLoadedInitialAuth" | "userId">,
  nextUserId: string | null,
): boolean {
  return !state.hasLoadedInitialAuth || state.userId !== nextUserId;
}

function omitPendingSectionId(
  pendingSectionIds: Record<string, true>,
  sectionId: string,
): Record<string, true> {
  const nextPending = { ...pendingSectionIds };
  delete nextPending[sectionId];
  return nextPending;
}

export function reduceLearnerWorkspaceState(
  state: LearnerWorkspaceState,
  event: LearnerWorkspaceEvent,
): LearnerWorkspaceState {
  switch (event.type) {
    case "AUTH_SIGNED_OUT":
      return {
        hasLoadedInitialAuth: true,
        isBookmarkPending: false,
        isNotePending: false,
        noteDraftText: "",
        noteError: null,
        pendingSectionIds: {},
        progressError: null,
        records: createEmptyGrammarLessonLearnerRecords(),
        status: "signed-out",
        userId: null,
      };

    case "AUTH_UNAVAILABLE":
      return {
        hasLoadedInitialAuth: true,
        isBookmarkPending: false,
        isNotePending: false,
        noteDraftText: "",
        noteError: null,
        pendingSectionIds: {},
        progressError: null,
        records: createEmptyGrammarLessonLearnerRecords(),
        status: "unavailable",
        userId: event.userId,
      };

    case "LOAD_STARTED":
      return {
        ...state,
        hasLoadedInitialAuth: true,
        noteError: null,
        progressError: null,
        status: "loading",
        userId: event.userId,
      };

    case "LOAD_SUCCEEDED": {
      const hasDirtyNoteForSameUser =
        state.userId === event.userId &&
        normalizeMultiline(state.noteDraftText) !==
          normalizeMultiline(state.records.lessonNote?.note_text ?? "");

      return {
        ...state,
        hasLoadedInitialAuth: true,
        noteDraftText: hasDirtyNoteForSameUser
          ? state.noteDraftText
          : (event.records.lessonNote?.note_text ?? ""),
        progressError: event.errorMessage,
        records: event.records,
        status: "ready",
        userId: event.userId,
      };
    }

    case "LESSON_PROGRESS_SYNCED":
      return {
        ...state,
        progressError: event.errorMessage ?? state.progressError,
        records: event.lessonProgress
          ? {
              ...state.records,
              lessonProgress: event.lessonProgress,
            }
          : state.records,
      };

    case "BOOKMARK_MUTATION_STARTED":
      return {
        ...state,
        isBookmarkPending: true,
        progressError: null,
      };

    case "BOOKMARK_MUTATION_SUCCEEDED":
      return {
        ...state,
        isBookmarkPending: false,
        progressError: null,
        records: {
          ...state.records,
          bookmark: event.bookmark,
        },
      };

    case "BOOKMARK_MUTATION_FAILED":
      return {
        ...state,
        isBookmarkPending: false,
        progressError: event.errorMessage,
      };

    case "SECTION_MUTATION_STARTED":
      return {
        ...state,
        pendingSectionIds: {
          ...state.pendingSectionIds,
          [event.sectionId]: true,
        },
        progressError: null,
      };

    case "SECTION_MUTATION_ROW_APPLIED": {
      const nextRows =
        event.mode === "upsert"
          ? upsertSectionProgressRow(
              state.records.sectionProgressRows,
              event.row,
            )
          : removeSectionProgressRow(
              state.records.sectionProgressRows,
              event.sectionId,
            );

      return {
        ...state,
        records: {
          ...state.records,
          sectionProgressRows: nextRows,
        },
      };
    }

    case "SECTION_MUTATION_FINISHED":
      return {
        ...state,
        pendingSectionIds: omitPendingSectionId(
          state.pendingSectionIds,
          event.sectionId,
        ),
        progressError: event.errorMessage ?? state.progressError,
        records: event.lessonProgress
          ? {
              ...state.records,
              lessonProgress: event.lessonProgress,
            }
          : state.records,
      };

    case "NOTE_DRAFT_CHANGED":
      return {
        ...state,
        noteDraftText: event.value,
        noteError: null,
      };

    case "NOTE_MUTATION_STARTED":
      return {
        ...state,
        isNotePending: true,
        noteError: null,
      };

    case "NOTE_MUTATION_SUCCEEDED":
      return {
        ...state,
        isNotePending: false,
        noteDraftText: event.noteText,
        noteError: null,
        records: {
          ...state.records,
          lessonNote: event.lessonNote,
        },
      };

    case "NOTE_MUTATION_FAILED":
      return {
        ...state,
        isNotePending: false,
        noteError: event.errorMessage,
      };
  }
}
