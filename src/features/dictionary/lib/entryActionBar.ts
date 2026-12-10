import type { TranslationKey } from "@/lib/i18n";

import type {
  EntryFavoriteErrorCode,
  EntryFavoriteRow,
  EntryReportReason,
} from "./entryActions";

export type EntryActionIntent = "favorite" | "report" | "share";

export type EntryActionNotice = {
  message: string;
  tone: "error" | "success";
} | null;

export type EntryLockedAction = "favorite" | "report" | null;
export type EntryLockedActionName = Exclude<EntryLockedAction, null>;

type EntryActionBarState = {
  activeLockedAction: EntryLockedAction;
  isReportOpen: boolean;
  isShareOpen: boolean;
  reportNotice: EntryActionNotice;
  shareNotice: EntryActionNotice;
};

type EntryActionBarAction =
  | { type: "closeReportPanel" }
  | { type: "favoriteClicked" }
  | {
      lockedAction: EntryLockedActionName;
      type: "setLockedActionVisibility";
      visible: boolean;
    }
  | { notice: EntryActionNotice; type: "setReportNotice" }
  | { notice: EntryActionNotice; type: "setShareNotice" }
  | { notice: NonNullable<EntryActionNotice>; type: "reportSubmitted" }
  | { type: "toggleReportPanel" }
  | { type: "toggleSharePanel" };

type DeferredEntryActionResolution =
  | "consume_noop"
  | "none"
  | "open_report"
  | "open_share"
  | "show_locked_favorite"
  | "show_locked_report"
  | "toggle_favorite"
  | "wait";

export type EntryFavoriteState =
  | { status: "signed_out" }
  | {
      entryKey: string;
      requestEpoch: number;
      status: "loading";
    }
  | {
      entryKey: string;
      errorCode: EntryFavoriteErrorCode | null;
      favorite: EntryFavoriteRow | null;
      status: "idle";
    }
  | {
      entryKey: string;
      favorite: EntryFavoriteRow | null;
      pendingAction: "remove" | "save";
      previousFavorite: EntryFavoriteRow | null;
      requestEpoch: number;
      status: "mutating";
    };

export type EntryFavoriteEvent =
  | { type: "SIGNED_OUT" }
  | {
      entryKey: string;
      requestEpoch: number;
      type: "LOAD_STARTED";
    }
  | {
      entryKey: string;
      favorite: EntryFavoriteRow | null;
      requestEpoch: number;
      type: "LOAD_SUCCEEDED";
    }
  | {
      entryKey: string;
      errorCode: EntryFavoriteErrorCode;
      requestEpoch: number;
      type: "LOAD_FAILED";
    }
  | {
      entryKey: string;
      type: "MUTATION_UNAVAILABLE";
    }
  | {
      entryKey: string;
      optimisticFavorite: EntryFavoriteRow;
      requestEpoch: number;
      type: "MUTATION_STARTED";
    }
  | {
      entryKey: string;
      favorite: EntryFavoriteRow | null;
      requestEpoch: number;
      type: "MUTATION_SUCCEEDED";
    }
  | {
      entryKey: string;
      errorCode: EntryFavoriteErrorCode;
      requestEpoch: number;
      type: "MUTATION_FAILED";
    };

export const ENTRY_REPORT_REASON_LABEL_KEYS: Record<
  EntryReportReason,
  TranslationKey
> = {
  typo: "entry.actions.reason.typo",
  translation: "entry.actions.reason.translation",
  grammar: "entry.actions.reason.grammar",
  relation: "entry.actions.reason.relation",
  other: "entry.actions.reason.other",
};

export const ENTRY_FAVORITE_ERROR_LABEL_KEYS: Record<
  EntryFavoriteErrorCode,
  TranslationKey
> = {
  "load-failed": "entry.actions.favoriteError.loadFailed",
  "not-configured": "entry.actions.favoriteError.notConfigured",
  unavailable: "entry.actions.favoriteError.unavailable",
  "update-failed": "entry.actions.favoriteError.updateFailed",
};

export function getEntryFavoriteKey(
  entryId: string | number,
  userId: string | null,
): string | null {
  return userId ? `${userId}:${String(entryId)}` : null;
}

export function createInitialEntryFavoriteState(
  entryId: string | number,
  userId: string | null,
): EntryFavoriteState {
  const entryKey = getEntryFavoriteKey(entryId, userId);
  if (!entryKey) {
    return { status: "signed_out" };
  }

  return {
    entryKey,
    requestEpoch: 0,
    status: "loading",
  };
}

export function reduceEntryFavoriteState(
  state: EntryFavoriteState,
  event: EntryFavoriteEvent,
): EntryFavoriteState {
  switch (event.type) {
    case "SIGNED_OUT":
      return { status: "signed_out" };

    case "LOAD_STARTED":
      return {
        entryKey: event.entryKey,
        requestEpoch: event.requestEpoch,
        status: "loading",
      };

    case "LOAD_SUCCEEDED":
      if (
        state.status !== "loading" ||
        state.entryKey !== event.entryKey ||
        state.requestEpoch !== event.requestEpoch
      ) {
        return state;
      }

      return {
        entryKey: event.entryKey,
        errorCode: null,
        favorite: event.favorite,
        status: "idle",
      };

    case "LOAD_FAILED":
      if (
        state.status !== "loading" ||
        state.entryKey !== event.entryKey ||
        state.requestEpoch !== event.requestEpoch
      ) {
        return state;
      }

      return {
        entryKey: event.entryKey,
        errorCode: event.errorCode,
        favorite: null,
        status: "idle",
      };

    case "MUTATION_UNAVAILABLE": {
      const currentFavorite =
        state.status === "idle" && state.entryKey === event.entryKey
          ? state.favorite
          : null;

      return {
        entryKey: event.entryKey,
        errorCode: "unavailable",
        favorite: currentFavorite,
        status: "idle",
      };
    }

    case "MUTATION_STARTED":
      if (state.status !== "idle" || state.entryKey !== event.entryKey) {
        return state;
      }

      if (state.favorite) {
        return {
          entryKey: event.entryKey,
          favorite: null,
          pendingAction: "remove",
          previousFavorite: state.favorite,
          requestEpoch: event.requestEpoch,
          status: "mutating",
        };
      }

      return {
        entryKey: event.entryKey,
        favorite: event.optimisticFavorite,
        pendingAction: "save",
        previousFavorite: null,
        requestEpoch: event.requestEpoch,
        status: "mutating",
      };

    case "MUTATION_SUCCEEDED":
      if (
        state.status !== "mutating" ||
        state.entryKey !== event.entryKey ||
        state.requestEpoch !== event.requestEpoch
      ) {
        return state;
      }

      return {
        entryKey: event.entryKey,
        errorCode: null,
        favorite: event.favorite,
        status: "idle",
      };

    case "MUTATION_FAILED":
      if (
        state.status !== "mutating" ||
        state.entryKey !== event.entryKey ||
        state.requestEpoch !== event.requestEpoch
      ) {
        return state;
      }

      return {
        entryKey: event.entryKey,
        errorCode: event.errorCode,
        favorite: state.previousFavorite,
        status: "idle",
      };
  }
}

export function deriveEntryFavoriteView(
  state: EntryFavoriteState,
  activeEntryKey: string | null,
): {
  errorCode: EntryFavoriteErrorCode | null;
  isFavorited: boolean;
  isLoading: boolean;
  isPending: boolean;
  pendingAction: "remove" | "save" | null;
} {
  if (!activeEntryKey) {
    return {
      errorCode: null,
      isFavorited: false,
      isLoading: false,
      isPending: false,
      pendingAction: null,
    };
  }

  if (
    state.status === "signed_out" ||
    state.entryKey !== activeEntryKey ||
    state.status === "loading"
  ) {
    return {
      errorCode: null,
      isFavorited: false,
      isLoading: true,
      isPending: false,
      pendingAction: null,
    };
  }

  if (state.status === "mutating") {
    return {
      errorCode: null,
      isFavorited: Boolean(state.favorite),
      isLoading: false,
      isPending: true,
      pendingAction: state.pendingAction,
    };
  }

  return {
    errorCode: state.errorCode,
    isFavorited: Boolean(state.favorite),
    isLoading: false,
    isPending: false,
    pendingAction: null,
  };
}

export function resolveDeferredEntryActionIntent(options: {
  hasFavoriteError: boolean;
  initialIntent: EntryActionIntent | undefined;
  isAuthenticated: boolean;
  isAuthReady: boolean;
  isFavoriteLoading: boolean;
}): DeferredEntryActionResolution {
  if (!options.initialIntent) {
    return "none";
  }

  if (options.initialIntent === "share") {
    return "open_share";
  }

  if (!options.isAuthReady) {
    return "wait";
  }

  if (options.initialIntent === "report") {
    return options.isAuthenticated ? "open_report" : "show_locked_report";
  }

  if (!options.isAuthenticated) {
    return "show_locked_favorite";
  }

  if (options.isFavoriteLoading) {
    return "wait";
  }

  return options.hasFavoriteError ? "consume_noop" : "toggle_favorite";
}

/**
 * Returns the closed/default action-bar state for a dictionary entry.
 */
export function createEntryActionBarInitialState(): EntryActionBarState {
  return {
    activeLockedAction: null,
    isReportOpen: false,
    isShareOpen: false,
    reportNotice: null,
    shareNotice: null,
  };
}

/**
 * Reduces action-bar UI events such as panel toggles, auth locks, and share or
 * report notices into the next entry action-bar state.
 */
export function entryActionBarReducer(
  state: EntryActionBarState,
  action: EntryActionBarAction,
): EntryActionBarState {
  switch (action.type) {
    case "toggleSharePanel":
      return {
        ...state,
        activeLockedAction: null,
        isReportOpen: false,
        isShareOpen: !state.isShareOpen,
        reportNotice: null,
        shareNotice: null,
      };
    case "toggleReportPanel":
      return {
        ...state,
        activeLockedAction: null,
        isReportOpen: !state.isReportOpen,
        isShareOpen: false,
        reportNotice: null,
        shareNotice: null,
      };
    case "favoriteClicked":
      return {
        ...state,
        activeLockedAction: null,
        reportNotice: null,
        shareNotice: null,
      };
    case "setLockedActionVisibility":
      if (action.visible) {
        return {
          ...state,
          activeLockedAction: action.lockedAction,
        };
      }

      return {
        ...state,
        activeLockedAction:
          state.activeLockedAction === action.lockedAction
            ? null
            : state.activeLockedAction,
      };
    case "setShareNotice":
      return {
        ...state,
        shareNotice: action.notice,
      };
    case "setReportNotice":
      return {
        ...state,
        reportNotice: action.notice,
      };
    case "reportSubmitted":
      return {
        ...state,
        isReportOpen: false,
        reportNotice: action.notice,
      };
    case "closeReportPanel":
      return {
        ...state,
        isReportOpen: false,
      };
    default:
      return state;
  }
}
