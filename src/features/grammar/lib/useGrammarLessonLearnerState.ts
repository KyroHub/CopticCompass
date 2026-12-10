"use client";

import type {
  GrammarLessonBundle,
  GrammarSectionDocument,
} from "@/content/grammar/schema";
import { createClient } from "@/lib/supabase/client";
import { normalizeMultiline } from "@/lib/validation";

import {
  buildGrammarLessonLearnerSummary,
  type GrammarLessonLearnerSummary,
} from "./grammarLearnerState";
import {
  deleteGrammarLessonBookmark,
  deleteGrammarLessonNote,
  deleteGrammarSectionProgress,
  removeSectionProgressRow,
  saveGrammarLessonBookmark,
  saveGrammarLessonNote,
  saveGrammarSectionProgress,
  syncGrammarLessonProgress,
  upsertSectionProgressRow,
} from "./grammarLessonLearnerClient";
import { useGrammarLessonLearnerData } from "./useGrammarLessonLearnerData";

import type { GrammarLessonLearnerStatus } from "./grammarLearnerWorkspaceState";

type UseGrammarLessonLearnerStateResult = {
  completedSectionIds: string[];
  hasUnsavedNoteChanges: boolean;
  isBookmarkPending: boolean;
  isNotePending: boolean;
  noteErrorMessage: string | null;
  noteText: string;
  noteUpdatedAt: string | null;
  pendingSectionIds: Record<string, true>;
  progressErrorMessage: string | null;
  saveNote: () => Promise<void>;
  sectionCompletionEnabled: boolean;
  setNoteText: (value: string) => void;
  status: GrammarLessonLearnerStatus;
  summary: GrammarLessonLearnerSummary;
  toggleBookmark: () => Promise<void>;
  toggleSectionComplete: (section: GrammarSectionDocument) => Promise<void>;
};

function createEmptySummary(lessonBundle: GrammarLessonBundle) {
  return buildGrammarLessonLearnerSummary({
    bookmarkRows: [],
    lessonBundle,
    lessonNoteRows: [],
    lessonProgressRows: [],
    sectionProgressRows: [],
  });
}

/**
 * Combines learner data loading with resource-scoped bookmark, note, and
 * concurrent section-completion mutations for one grammar lesson.
 */
export function useGrammarLessonLearnerState(
  lessonBundle: GrammarLessonBundle,
): UseGrammarLessonLearnerStateResult {
  const lesson = lessonBundle.lesson;
  const { dispatch, getLatestState, state, user } =
    useGrammarLessonLearnerData(lessonBundle);
  const { bookmark, lessonNote, lessonProgress, sectionProgressRows } =
    state.records;

  const summary = buildGrammarLessonLearnerSummary({
    bookmarkRows: bookmark ? [bookmark] : [],
    lessonBundle,
    lessonNoteRows: lessonNote ? [lessonNote] : [],
    lessonProgressRows: lessonProgress ? [lessonProgress] : [],
    sectionProgressRows,
  });
  const normalizedNoteText = normalizeMultiline(state.noteDraftText);
  const savedNoteText = lessonNote?.note_text ?? "";
  const hasUnsavedNoteChanges = normalizedNoteText !== savedNoteText;
  const completedSectionIds = sectionProgressRows.map((row) => row.section_id);

  function setNoteText(value: string) {
    dispatch({ type: "NOTE_DRAFT_CHANGED", value });
  }

  async function toggleBookmark() {
    if (state.isBookmarkPending) {
      return;
    }

    if (!user) {
      dispatch({ type: "AUTH_SIGNED_OUT" });
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
      return;
    }

    dispatch({ type: "BOOKMARK_MUTATION_STARTED" });

    if (getLatestState().records.bookmark) {
      const result = await deleteGrammarLessonBookmark(
        supabase,
        user.id,
        lesson.id,
      );

      if (result.isUnavailable) {
        dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
      } else if (result.errorMessage) {
        dispatch({
          type: "BOOKMARK_MUTATION_FAILED",
          errorMessage: result.errorMessage,
        });
      } else {
        dispatch({ type: "BOOKMARK_MUTATION_SUCCEEDED", bookmark: null });
      }
      return;
    }

    const result = await saveGrammarLessonBookmark(supabase, user.id, lesson);

    if (result.isUnavailable) {
      dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
    } else if (result.errorMessage || !result.data) {
      dispatch({
        type: "BOOKMARK_MUTATION_FAILED",
        errorMessage:
          result.errorMessage ?? "Could not update your bookmark right now.",
      });
    } else {
      dispatch({
        type: "BOOKMARK_MUTATION_SUCCEEDED",
        bookmark: result.data,
      });
    }
  }

  async function toggleSectionComplete(section: GrammarSectionDocument) {
    if (getLatestState().pendingSectionIds[section.id]) {
      return;
    }

    if (!user) {
      dispatch({ type: "AUTH_SIGNED_OUT" });
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
      return;
    }

    const isCompleted = getLatestState().records.sectionProgressRows.some(
      (row) => row.section_id === section.id,
    );

    dispatch({ type: "SECTION_MUTATION_STARTED", sectionId: section.id });

    if (isCompleted) {
      const deleteResult = await deleteGrammarSectionProgress(
        supabase,
        user.id,
        section.id,
      );

      if (deleteResult.isUnavailable) {
        dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
        return;
      }

      if (deleteResult.errorMessage) {
        dispatch({
          type: "SECTION_MUTATION_FINISHED",
          sectionId: section.id,
          errorMessage: deleteResult.errorMessage,
        });
        return;
      }

      const nextRows = removeSectionProgressRow(
        getLatestState().records.sectionProgressRows,
        section.id,
      );
      dispatch({
        type: "SECTION_MUTATION_ROW_APPLIED",
        mode: "remove",
        sectionId: section.id,
      });

      const progressResult = await syncGrammarLessonProgress(supabase, {
        completedSections: nextRows.length,
        currentCompletedAt: null,
        lesson,
        userId: user.id,
      });

      if (progressResult.isUnavailable) {
        dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
        return;
      }

      dispatch({
        type: "SECTION_MUTATION_FINISHED",
        sectionId: section.id,
        lessonProgress: progressResult.data,
        errorMessage: progressResult.errorMessage,
      });
      return;
    }

    const saveResult = await saveGrammarSectionProgress(
      supabase,
      user.id,
      lesson,
      section,
    );

    if (saveResult.isUnavailable) {
      dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
      return;
    }

    if (saveResult.errorMessage || !saveResult.data) {
      dispatch({
        type: "SECTION_MUTATION_FINISHED",
        sectionId: section.id,
        errorMessage:
          saveResult.errorMessage ??
          "Could not update your section progress right now.",
      });
      return;
    }

    const nextRows = upsertSectionProgressRow(
      getLatestState().records.sectionProgressRows,
      saveResult.data,
    );
    dispatch({
      type: "SECTION_MUTATION_ROW_APPLIED",
      mode: "upsert",
      sectionId: section.id,
      row: saveResult.data,
    });

    const progressResult = await syncGrammarLessonProgress(supabase, {
      completedSections: nextRows.length,
      currentCompletedAt:
        getLatestState().records.lessonProgress?.completed_at ?? null,
      lesson,
      userId: user.id,
    });

    if (progressResult.isUnavailable) {
      dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
      return;
    }

    dispatch({
      type: "SECTION_MUTATION_FINISHED",
      sectionId: section.id,
      lessonProgress: progressResult.data,
      errorMessage: progressResult.errorMessage,
    });
  }

  async function saveNote() {
    if (state.isNotePending) {
      return;
    }

    if (!user) {
      dispatch({ type: "AUTH_SIGNED_OUT" });
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
      return;
    }

    const nextNote = normalizeMultiline(getLatestState().noteDraftText);
    dispatch({ type: "NOTE_MUTATION_STARTED" });

    if (!nextNote) {
      const result = await deleteGrammarLessonNote(
        supabase,
        user.id,
        lesson.id,
      );

      if (result.isUnavailable) {
        dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
      } else if (result.errorMessage) {
        dispatch({
          type: "NOTE_MUTATION_FAILED",
          errorMessage: result.errorMessage,
        });
      } else {
        dispatch({
          type: "NOTE_MUTATION_SUCCEEDED",
          lessonNote: null,
          noteText: "",
        });
      }
      return;
    }

    const result = await saveGrammarLessonNote(
      supabase,
      user.id,
      lesson,
      nextNote,
    );

    if (result.isUnavailable) {
      dispatch({ type: "AUTH_UNAVAILABLE", userId: user.id });
    } else if (result.errorMessage || !result.data) {
      dispatch({
        type: "NOTE_MUTATION_FAILED",
        errorMessage:
          result.errorMessage ?? "Could not save your lesson note right now.",
      });
    } else {
      dispatch({
        type: "NOTE_MUTATION_SUCCEEDED",
        lessonNote: result.data,
        noteText: result.data.note_text,
      });
    }
  }

  return {
    completedSectionIds,
    hasUnsavedNoteChanges,
    isBookmarkPending: state.isBookmarkPending,
    isNotePending: state.isNotePending,
    noteErrorMessage: state.noteError,
    noteText: state.noteDraftText,
    noteUpdatedAt: lessonNote?.updated_at ?? null,
    pendingSectionIds: state.pendingSectionIds,
    progressErrorMessage: state.progressError,
    saveNote,
    sectionCompletionEnabled: state.status === "ready",
    setNoteText,
    status: state.status,
    summary:
      state.status === "unavailable"
        ? createEmptySummary(lessonBundle)
        : summary,
    toggleBookmark,
    toggleSectionComplete,
  };
}
