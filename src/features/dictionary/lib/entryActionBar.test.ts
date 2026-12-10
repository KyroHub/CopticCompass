import { describe, expect, it } from "vitest";

import {
  createEntryActionBarInitialState,
  createInitialEntryFavoriteState,
  deriveEntryFavoriteView,
  entryActionBarReducer,
  getEntryFavoriteKey,
  reduceEntryFavoriteState,
  resolveDeferredEntryActionIntent,
} from "./entryActionBar";

describe("entry action bar reducer", () => {
  it("toggles the share panel while clearing notices and closing the report panel", () => {
    const nextState = entryActionBarReducer(
      {
        activeLockedAction: "report",
        isReportOpen: true,
        isShareOpen: false,
        reportNotice: {
          message: "Report saved",
          tone: "success",
        },
        shareNotice: {
          message: "Copied",
          tone: "success",
        },
      },
      { type: "toggleSharePanel" },
    );

    expect(nextState).toEqual({
      activeLockedAction: null,
      isReportOpen: false,
      isShareOpen: true,
      reportNotice: null,
      shareNotice: null,
    });
  });

  it("keeps the current panels in place when the favorite button is used", () => {
    const nextState = entryActionBarReducer(
      {
        activeLockedAction: "favorite",
        isReportOpen: false,
        isShareOpen: true,
        reportNotice: {
          message: "Report saved",
          tone: "success",
        },
        shareNotice: {
          message: "Copied",
          tone: "success",
        },
      },
      { type: "favoriteClicked" },
    );

    expect(nextState).toEqual({
      activeLockedAction: null,
      isReportOpen: false,
      isShareOpen: true,
      reportNotice: null,
      shareNotice: null,
    });
  });

  it("stores a submitted report notice and closes the report panel", () => {
    const nextState = entryActionBarReducer(
      {
        ...createEntryActionBarInitialState(),
        isReportOpen: true,
      },
      {
        notice: {
          message: "Thanks for the report",
          tone: "success",
        },
        type: "reportSubmitted",
      },
    );

    expect(nextState).toEqual({
      activeLockedAction: null,
      isReportOpen: false,
      isShareOpen: false,
      reportNotice: {
        message: "Thanks for the report",
        tone: "success",
      },
      shareNotice: null,
    });
  });

  it("only clears the matching locked action when a tooltip closes", () => {
    const nextState = entryActionBarReducer(
      {
        ...createEntryActionBarInitialState(),
        activeLockedAction: "favorite",
      },
      {
        lockedAction: "report",
        type: "setLockedActionVisibility",
        visible: false,
      },
    );

    expect(nextState.activeLockedAction).toBe("favorite");
  });
});

describe("resolveDeferredEntryActionIntent", () => {
  it("waits for auth hydration before resolving report or favorite intents so signed-in clicks are never treated as signed-out", () => {
    expect(
      resolveDeferredEntryActionIntent({
        hasFavoriteError: false,
        initialIntent: "report",
        isAuthenticated: false,
        isAuthReady: false,
        isFavoriteLoading: false,
      }),
    ).toBe("wait");

    expect(
      resolveDeferredEntryActionIntent({
        hasFavoriteError: false,
        initialIntent: "report",
        isAuthenticated: true,
        isAuthReady: true,
        isFavoriteLoading: true,
      }),
    ).toBe("open_report");

    expect(
      resolveDeferredEntryActionIntent({
        hasFavoriteError: false,
        initialIntent: "favorite",
        isAuthenticated: true,
        isAuthReady: true,
        isFavoriteLoading: true,
      }),
    ).toBe("wait");

    expect(
      resolveDeferredEntryActionIntent({
        hasFavoriteError: false,
        initialIntent: "favorite",
        isAuthenticated: true,
        isAuthReady: true,
        isFavoriteLoading: false,
      }),
    ).toBe("toggle_favorite");

    expect(
      resolveDeferredEntryActionIntent({
        hasFavoriteError: false,
        initialIntent: "favorite",
        isAuthenticated: false,
        isAuthReady: true,
        isFavoriteLoading: false,
      }),
    ).toBe("show_locked_favorite");
  });
});

describe("entry favorite state machine", () => {
  it("eliminates the auth-hydration render gap, blocks concurrent toggles, and discards stale request epochs", () => {
    const signedOut = createInitialEntryFavoriteState(42, null);
    const keyUser1 = getEntryFavoriteKey(42, "user-1");

    // On the exact render where userId hydrates from null -> "user-1", view reports isLoading: true immediately
    expect(deriveEntryFavoriteView(signedOut, keyUser1).isLoading).toBe(true);

    let state = reduceEntryFavoriteState(signedOut, {
      entryKey: keyUser1!,
      requestEpoch: 1,
      type: "LOAD_STARTED",
    });

    // Stale load from a superseded epoch is ignored
    const afterStaleLoad = reduceEntryFavoriteState(state, {
      entryKey: keyUser1!,
      favorite: {
        created_at: "2026-05-01T00:00:00.000Z",
        entry_id: "42",
        user_id: "user-1",
      },
      requestEpoch: 0,
      type: "LOAD_SUCCEEDED",
    });
    expect(afterStaleLoad).toBe(state);

    state = reduceEntryFavoriteState(state, {
      entryKey: keyUser1!,
      favorite: null,
      requestEpoch: 1,
      type: "LOAD_SUCCEEDED",
    });
    expect(deriveEntryFavoriteView(state, keyUser1)).toMatchObject({
      isFavorited: false,
      isLoading: false,
      isPending: false,
    });

    const optimisticRow = {
      created_at: "2026-05-26T10:00:00.000Z",
      entry_id: "42",
      user_id: "user-1",
    };
    state = reduceEntryFavoriteState(state, {
      entryKey: keyUser1!,
      optimisticFavorite: optimisticRow,
      requestEpoch: 2,
      type: "MUTATION_STARTED",
    });
    expect(deriveEntryFavoriteView(state, keyUser1)).toMatchObject({
      isFavorited: true,
      isPending: true,
      pendingAction: "save",
    });

    // Concurrent MUTATION_STARTED while mutating is ignored
    const concurrentToggle = reduceEntryFavoriteState(state, {
      entryKey: keyUser1!,
      optimisticFavorite: optimisticRow,
      requestEpoch: 3,
      type: "MUTATION_STARTED",
    });
    expect(concurrentToggle).toBe(state);

    // Failed mutation rolls back optimistic favorite cleanly
    const rolledBack = reduceEntryFavoriteState(state, {
      entryKey: keyUser1!,
      errorCode: "update-failed",
      requestEpoch: 2,
      type: "MUTATION_FAILED",
    });
    expect(deriveEntryFavoriteView(rolledBack, keyUser1)).toMatchObject({
      errorCode: "update-failed",
      isFavorited: false,
      isPending: false,
      pendingAction: null,
    });
  });
});
