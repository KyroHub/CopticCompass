"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { isMissingSupabaseTableError } from "@/lib/supabase/errors";

import {
  createInitialEntryFavoriteState,
  deriveEntryFavoriteView,
  getEntryFavoriteKey,
  reduceEntryFavoriteState,
  type EntryFavoriteEvent,
  type EntryFavoriteState,
} from "./entryActionBar";

import type { EntryFavoriteInsert, EntryFavoriteRow } from "./entryActions";

/**
 * Loads and toggles the current user's favorite state for a dictionary entry,
 * guarding against concurrent toggles and stale async responses across entry or
 * user switches.
 */
export function useEntryFavorite(
  entryId: string | number,
  userId: string | null,
) {
  const activeEntryKey = getEntryFavoriteKey(entryId, userId);
  const [state, setState] = useState<EntryFavoriteState>(() =>
    createInitialEntryFavoriteState(entryId, userId),
  );
  const latestStateRef = useRef<EntryFavoriteState>(state);
  const requestEpochRef = useRef(0);

  const dispatch = useCallback((event: EntryFavoriteEvent) => {
    const nextState = reduceEntryFavoriteState(latestStateRef.current, event);
    latestStateRef.current = nextState;
    setState(nextState);
    return nextState;
  }, []);

  useEffect(() => {
    let isMounted = true;
    const entryKey = getEntryFavoriteKey(entryId, userId);
    const requestEpoch = requestEpochRef.current + 1;
    requestEpochRef.current = requestEpoch;

    async function syncFavorite() {
      if (!userId || !entryKey) {
        if (isMounted) {
          dispatch({ type: "SIGNED_OUT" });
        }
        return;
      }

      if (isMounted) {
        dispatch({
          entryKey,
          requestEpoch,
          type: "LOAD_STARTED",
        });
      }

      const supabase = createClient();
      if (!supabase) {
        if (isMounted) {
          dispatch({
            entryKey,
            errorCode: "unavailable",
            requestEpoch,
            type: "LOAD_FAILED",
          });
        }
        return;
      }

      const { data, error } = await supabase
        .from("entry_favorites")
        .select("*")
        .eq("user_id", userId)
        .eq("entry_id", String(entryId))
        .maybeSingle();

      if (!isMounted || requestEpochRef.current !== requestEpoch) {
        return;
      }

      if (error) {
        dispatch({
          entryKey,
          errorCode: isMissingSupabaseTableError(error)
            ? "not-configured"
            : "load-failed",
          requestEpoch,
          type: "LOAD_FAILED",
        });
        return;
      }

      dispatch({
        entryKey,
        favorite: data ?? null,
        requestEpoch,
        type: "LOAD_SUCCEEDED",
      });
    }

    void syncFavorite();

    return () => {
      isMounted = false;
    };
  }, [dispatch, entryId, userId]);

  const toggleFavorite = useCallback(async () => {
    const entryKey = getEntryFavoriteKey(entryId, userId);
    if (!userId || !entryKey) {
      return;
    }

    const currentState = latestStateRef.current;
    if (currentState.status !== "idle" || currentState.entryKey !== entryKey) {
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      dispatch({
        entryKey,
        type: "MUTATION_UNAVAILABLE",
      });
      return;
    }

    const requestEpoch = requestEpochRef.current + 1;
    requestEpochRef.current = requestEpoch;
    const favoritePayload: EntryFavoriteInsert = {
      entry_id: String(entryId),
      user_id: userId,
    };
    const optimisticFavorite: EntryFavoriteRow = {
      created_at: new Date().toISOString(),
      ...favoritePayload,
    };
    const wasRemoving = Boolean(currentState.favorite);

    const startedState = dispatch({
      entryKey,
      optimisticFavorite,
      requestEpoch,
      type: "MUTATION_STARTED",
    });
    if (
      startedState.status !== "mutating" ||
      startedState.requestEpoch !== requestEpoch
    ) {
      return;
    }

    if (wasRemoving) {
      const { error } = await supabase
        .from("entry_favorites")
        .delete()
        .eq("user_id", userId)
        .eq("entry_id", String(entryId));

      if (error) {
        dispatch({
          entryKey,
          errorCode: isMissingSupabaseTableError(error)
            ? "not-configured"
            : "update-failed",
          requestEpoch,
          type: "MUTATION_FAILED",
        });
        return;
      }

      dispatch({
        entryKey,
        favorite: null,
        requestEpoch,
        type: "MUTATION_SUCCEEDED",
      });
      return;
    }

    const { data, error } = await supabase
      .from("entry_favorites")
      .upsert(favoritePayload, { onConflict: "user_id,entry_id" })
      .select("*")
      .maybeSingle();

    if (error) {
      dispatch({
        entryKey,
        errorCode: isMissingSupabaseTableError(error)
          ? "not-configured"
          : "update-failed",
        requestEpoch,
        type: "MUTATION_FAILED",
      });
      return;
    }

    dispatch({
      entryKey,
      favorite: data ?? optimisticFavorite,
      requestEpoch,
      type: "MUTATION_SUCCEEDED",
    });
  }, [dispatch, entryId, userId]);

  const view = deriveEntryFavoriteView(state, activeEntryKey);

  return {
    ...view,
    toggleFavorite,
  };
}
