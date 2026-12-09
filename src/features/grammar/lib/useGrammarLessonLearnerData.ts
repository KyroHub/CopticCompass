"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { GrammarLessonBundle } from "@/content/grammar/schema";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/client";
import { loadBrowserUser } from "@/lib/supabase/clientAuth";

import {
  createInitialLearnerWorkspaceState,
  reduceLearnerWorkspaceState,
  shouldReloadLearnerForAuthChange,
  type LearnerWorkspaceEvent,
  type LearnerWorkspaceState,
} from "./grammarLearnerWorkspaceState";
import {
  loadGrammarLessonLearnerRecords,
  syncGrammarLessonProgress,
} from "./grammarLessonLearnerClient";

import type { User } from "@supabase/supabase-js";

type UseGrammarLessonLearnerDataResult = {
  dispatch: (event: LearnerWorkspaceEvent) => LearnerWorkspaceState;
  getLatestState: () => LearnerWorkspaceState;
  state: LearnerWorkspaceState;
  user: User | null;
};

/**
 * Loads the current browser user together with the persisted learner records
 * for one lesson, ignoring background token-refresh events when the user ID has
 * not changed so unsaved drafts and UI layout remain stable.
 */
export function useGrammarLessonLearnerData(
  lessonBundle: GrammarLessonBundle,
): UseGrammarLessonLearnerDataResult {
  const supabaseAvailable = hasSupabaseEnv();
  const [supabase] = useState(() =>
    supabaseAvailable ? createClient() : null,
  );
  const lesson = lessonBundle.lesson;
  const lessonSectionOrderKey = lesson.sectionOrder.join("|");
  const initialState = createInitialLearnerWorkspaceState(Boolean(supabase));
  const [state, setState] = useState<LearnerWorkspaceState>(initialState);
  const [user, setUser] = useState<User | null>(null);
  const latestStateRef = useRef<LearnerWorkspaceState>(initialState);

  const dispatch = useCallback((event: LearnerWorkspaceEvent) => {
    const nextState = reduceLearnerWorkspaceState(
      latestStateRef.current,
      event,
    );
    latestStateRef.current = nextState;
    setState(nextState);
    return nextState;
  }, []);

  const getLatestState = useCallback(() => latestStateRef.current, []);

  useEffect(() => {
    if (!supabaseAvailable || !supabase) {
      return;
    }

    let isMounted = true;
    let activeAuthUserId: string | null | undefined;
    let loadEpoch = 0;

    const loadLearnerState = async (
      currentUser: User | null,
      forceLessonReload = false,
    ) => {
      const nextUserId = currentUser?.id ?? null;

      if (
        !forceLessonReload &&
        activeAuthUserId !== undefined &&
        activeAuthUserId === nextUserId &&
        !shouldReloadLearnerForAuthChange(latestStateRef.current, nextUserId)
      ) {
        if (isMounted && currentUser) {
          setUser(currentUser);
        }
        return;
      }

      activeAuthUserId = nextUserId;
      const requestEpoch = ++loadEpoch;

      if (!currentUser) {
        if (!isMounted) {
          return;
        }
        setUser(null);
        dispatch({ type: "AUTH_SIGNED_OUT" });
        return;
      }

      if (!isMounted) {
        return;
      }

      setUser(currentUser);
      dispatch({ type: "LOAD_STARTED", userId: currentUser.id });

      const loadResult = await loadGrammarLessonLearnerRecords(
        supabase,
        currentUser.id,
        lesson.id,
      );

      if (!isMounted || requestEpoch !== loadEpoch) {
        return;
      }

      if (loadResult.isUnavailable) {
        dispatch({ type: "AUTH_UNAVAILABLE", userId: currentUser.id });
        return;
      }

      dispatch({
        type: "LOAD_SUCCEEDED",
        userId: currentUser.id,
        records: loadResult.records,
        errorMessage: loadResult.errorMessage,
      });

      const progressResult = await syncGrammarLessonProgress(supabase, {
        completedSections: loadResult.records.sectionProgressRows.length,
        currentCompletedAt:
          loadResult.records.lessonProgress?.completed_at ?? null,
        lesson,
        userId: currentUser.id,
      });

      if (!isMounted || requestEpoch !== loadEpoch) {
        return;
      }

      if (progressResult.isUnavailable) {
        dispatch({ type: "AUTH_UNAVAILABLE", userId: currentUser.id });
        return;
      }

      dispatch({
        type: "LESSON_PROGRESS_SYNCED",
        lessonProgress: progressResult.data,
        errorMessage: progressResult.errorMessage,
      });
    };

    void loadBrowserUser(supabase)
      .then((nextUser) => loadLearnerState(nextUser, true))
      .catch(() => loadLearnerState(null, true));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadLearnerState(session?.user ?? null, false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [
    dispatch,
    lesson,
    lesson.id,
    lesson.slug,
    lessonSectionOrderKey,
    supabase,
    supabaseAvailable,
  ]);

  return {
    dispatch,
    getLatestState,
    state,
    user,
  };
}
