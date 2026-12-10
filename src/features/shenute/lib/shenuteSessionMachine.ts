import type { ChatMessageLike } from "@/features/shenute/shared";

type ShenuteSessionPhase =
  | "booting"
  | "clearing"
  | "idle"
  | "restoring"
  | "saving"
  | "switching";

type ShenuteSessionMachineState = {
  activeSessionId: string | null;
  cancelledAssistantMessageIds: string[];
  hasLocalActivityBeforeRestore: boolean;
  hasRestoredHistory: boolean;
  loadingSessionId: string | null;
  phase: ShenuteSessionPhase;
  requestEpoch: number;
  savingSessionId: string | null;
  sessionId: string;
};

type ShenuteSessionMachineEvent =
  | { type: "LOCAL_TURN_RECORDED" }
  | {
      assistantMessageId: string | null;
      type: "ASSISTANT_TURN_CANCELLED";
    }
  | {
      assistantMessageId: string;
      type: "ASSISTANT_TURN_REGENERATED";
    }
  | { type: "RESTORE_STARTED" }
  | {
      requestEpoch: number;
      restoredSessionId: string | null;
      type: "RESTORE_COMPLETED";
    }
  | {
      nextSessionId: string;
      type: "HANDOFF_RESTORED";
    }
  | {
      sessionId: string;
      type: "SAVE_STARTED";
    }
  | {
      persistedSessionId: string | null;
      requestEpoch: number;
      savedSessionId: string;
      type: "SAVE_COMPLETED";
    }
  | {
      targetSessionId: string;
      type: "SWITCH_STARTED";
    }
  | {
      loadedSessionId: string | null;
      requestEpoch: number;
      type: "SWITCH_COMPLETED";
    }
  | {
      sessionIdToClear: string | null;
      type: "CLEAR_STARTED";
    }
  | {
      nextSessionId: string;
      requestEpoch: number;
      succeeded: boolean;
      type: "CLEAR_COMPLETED";
    }
  | {
      nextSessionId: string;
      type: "NEW_CONVERSATION_STARTED";
    };

export function createInitialShenuteSessionMachineState(
  initialSessionId: string,
): ShenuteSessionMachineState {
  return {
    activeSessionId: null,
    cancelledAssistantMessageIds: [],
    hasLocalActivityBeforeRestore: false,
    hasRestoredHistory: false,
    loadingSessionId: null,
    phase: "booting",
    requestEpoch: 0,
    savingSessionId: null,
    sessionId: initialSessionId,
  };
}

export function getPersistableShenuteHistoryMessages<T extends ChatMessageLike>(
  messages: readonly T[],
  cancelledAssistantMessageIds: ReadonlySet<string> | readonly string[],
): T[] {
  const cancelledSet =
    cancelledAssistantMessageIds instanceof Set
      ? cancelledAssistantMessageIds
      : new Set(cancelledAssistantMessageIds);

  if (cancelledSet.size === 0) {
    return [...messages];
  }

  return messages.filter(
    (message) =>
      !(message.role === "assistant" && cancelledSet.has(message.id)),
  );
}

export function reduceShenuteSessionMachineState(
  state: ShenuteSessionMachineState,
  event: ShenuteSessionMachineEvent,
): ShenuteSessionMachineState {
  switch (event.type) {
    case "LOCAL_TURN_RECORDED":
      if (state.hasRestoredHistory || state.hasLocalActivityBeforeRestore) {
        return state;
      }

      return {
        ...state,
        hasLocalActivityBeforeRestore: true,
      };

    case "ASSISTANT_TURN_CANCELLED": {
      if (!event.assistantMessageId) {
        return state;
      }

      if (
        state.cancelledAssistantMessageIds.includes(event.assistantMessageId)
      ) {
        return state;
      }

      return {
        ...state,
        cancelledAssistantMessageIds: [
          ...state.cancelledAssistantMessageIds,
          event.assistantMessageId,
        ],
      };
    }

    case "ASSISTANT_TURN_REGENERATED": {
      if (
        !state.cancelledAssistantMessageIds.includes(event.assistantMessageId)
      ) {
        return state;
      }

      return {
        ...state,
        cancelledAssistantMessageIds: state.cancelledAssistantMessageIds.filter(
          (id) => id !== event.assistantMessageId,
        ),
      };
    }

    case "RESTORE_STARTED":
      if (state.hasRestoredHistory || state.phase === "restoring") {
        return state;
      }

      return {
        ...state,
        phase: "restoring",
        requestEpoch: state.requestEpoch + 1,
      };

    case "RESTORE_COMPLETED":
      if (event.requestEpoch !== state.requestEpoch) {
        return {
          ...state,
          hasRestoredHistory: true,
        };
      }

      if (state.hasLocalActivityBeforeRestore) {
        return {
          ...state,
          hasRestoredHistory: true,
          phase: "idle",
        };
      }

      return {
        ...state,
        activeSessionId: event.restoredSessionId,
        cancelledAssistantMessageIds: [],
        hasRestoredHistory: true,
        phase: "idle",
        sessionId: event.restoredSessionId ?? state.sessionId,
      };

    case "HANDOFF_RESTORED":
      return {
        ...state,
        activeSessionId: null,
        cancelledAssistantMessageIds: [],
        hasLocalActivityBeforeRestore: false,
        hasRestoredHistory: true,
        loadingSessionId: null,
        phase: "idle",
        requestEpoch: state.requestEpoch + 1,
        savingSessionId: null,
        sessionId: event.nextSessionId,
      };

    case "SAVE_STARTED":
      if (state.phase === "saving") {
        return state;
      }

      return {
        ...state,
        phase: "saving",
        savingSessionId: event.sessionId,
      };

    case "SAVE_COMPLETED": {
      const isMatchingSession =
        event.requestEpoch === state.requestEpoch &&
        state.sessionId === event.savedSessionId;
      const nextPhase = state.phase === "saving" ? "idle" : state.phase;

      if (!isMatchingSession) {
        return {
          ...state,
          phase: nextPhase,
          savingSessionId: null,
        };
      }

      return {
        ...state,
        activeSessionId: event.persistedSessionId ?? state.activeSessionId,
        phase: nextPhase,
        savingSessionId: null,
        sessionId: event.persistedSessionId ?? state.sessionId,
      };
    }

    case "SWITCH_STARTED":
      return {
        ...state,
        loadingSessionId: event.targetSessionId,
        phase: "switching",
        requestEpoch: state.requestEpoch + 1,
        savingSessionId: null,
      };

    case "SWITCH_COMPLETED":
      if (event.requestEpoch !== state.requestEpoch) {
        return state;
      }

      if (!event.loadedSessionId) {
        return {
          ...state,
          loadingSessionId: null,
          phase: "idle",
        };
      }

      return {
        ...state,
        activeSessionId: event.loadedSessionId,
        cancelledAssistantMessageIds: [],
        hasLocalActivityBeforeRestore: false,
        loadingSessionId: null,
        phase: "idle",
        sessionId: event.loadedSessionId,
      };

    case "CLEAR_STARTED":
      return {
        ...state,
        phase: "clearing",
        requestEpoch: state.requestEpoch + 1,
        savingSessionId: null,
      };

    case "CLEAR_COMPLETED":
      if (event.requestEpoch !== state.requestEpoch) {
        return state;
      }

      if (!event.succeeded) {
        return {
          ...state,
          phase: "idle",
        };
      }

      return {
        ...state,
        activeSessionId: null,
        cancelledAssistantMessageIds: [],
        hasLocalActivityBeforeRestore: false,
        loadingSessionId: null,
        phase: "idle",
        sessionId: event.nextSessionId,
      };

    case "NEW_CONVERSATION_STARTED":
      return {
        ...state,
        activeSessionId: null,
        cancelledAssistantMessageIds: [],
        hasLocalActivityBeforeRestore: false,
        loadingSessionId: null,
        phase: "idle",
        requestEpoch: state.requestEpoch + 1,
        savingSessionId: null,
        sessionId: event.nextSessionId,
      };
  }
}
