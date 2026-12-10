import type {
  ShenuteFeedbackSignal,
  ShenuteReactionSignal,
} from "@/features/shenute/shared";

type ShenuteFeedbackRequestState = {
  message: string;
  status: "error" | "pending" | "success";
};

type ShenuteMessageFeedbackItem = {
  adminDraft: string;
  committedReaction: ShenuteReactionSignal | null;
  ragSync: "idle" | "ingested" | "rag_failed";
  request: ShenuteFeedbackRequestState | null;
};

export type ShenuteFeedbackMachineState = {
  byMessageId: Record<string, ShenuteMessageFeedbackItem>;
};

export type ShenuteFeedbackMachineEvent =
  | {
      draft: string;
      messageId: string;
      type: "ADMIN_DRAFT_UPDATED";
    }
  | {
      errorMessage: string;
      messageId: string;
      type: "VALIDATION_FAILED";
    }
  | {
      messageId: string;
      pendingMessage: string;
      type: "SUBMIT_STARTED";
    }
  | {
      messageId: string;
      ragIngested: boolean;
      ragWarning: boolean;
      signal: ShenuteFeedbackSignal;
      successMessage: string;
      type: "SUBMIT_SUCCEEDED";
    }
  | {
      errorMessage: string;
      messageId: string;
      type: "SUBMIT_FAILED";
    }
  | {
      type: "RESET_ALL";
    };

function getOrCreateMessageFeedbackItem(
  state: ShenuteFeedbackMachineState,
  messageId: string,
): ShenuteMessageFeedbackItem {
  return (
    state.byMessageId[messageId] ?? {
      adminDraft: "",
      committedReaction: null,
      ragSync: "idle",
      request: null,
    }
  );
}

export function createInitialShenuteFeedbackMachineState(): ShenuteFeedbackMachineState {
  return {
    byMessageId: {},
  };
}

export function isShenuteMessageFeedbackPending(
  state: ShenuteFeedbackMachineState,
  messageId: string,
): boolean {
  return state.byMessageId[messageId]?.request?.status === "pending";
}

export function reduceShenuteFeedbackMachineState(
  state: ShenuteFeedbackMachineState,
  event: ShenuteFeedbackMachineEvent,
): ShenuteFeedbackMachineState {
  switch (event.type) {
    case "RESET_ALL":
      return createInitialShenuteFeedbackMachineState();

    case "ADMIN_DRAFT_UPDATED": {
      const current = getOrCreateMessageFeedbackItem(state, event.messageId);
      return {
        byMessageId: {
          ...state.byMessageId,
          [event.messageId]: {
            ...current,
            adminDraft: event.draft,
          },
        },
      };
    }

    case "VALIDATION_FAILED": {
      const current = getOrCreateMessageFeedbackItem(state, event.messageId);
      if (current.request?.status === "pending") {
        return state;
      }

      return {
        byMessageId: {
          ...state.byMessageId,
          [event.messageId]: {
            ...current,
            request: {
              message: event.errorMessage,
              status: "error",
            },
          },
        },
      };
    }

    case "SUBMIT_STARTED": {
      const current = getOrCreateMessageFeedbackItem(state, event.messageId);
      if (current.request?.status === "pending") {
        return state;
      }

      return {
        byMessageId: {
          ...state.byMessageId,
          [event.messageId]: {
            ...current,
            request: {
              message: event.pendingMessage,
              status: "pending",
            },
          },
        },
      };
    }

    case "SUBMIT_SUCCEEDED": {
      const current = getOrCreateMessageFeedbackItem(state, event.messageId);
      const isAdminNote = event.signal === "admin_feedback";
      let nextRagSync = current.ragSync;
      let nextAdminDraft = current.adminDraft;

      if (isAdminNote) {
        if (event.ragIngested) {
          nextRagSync = "ingested";
          nextAdminDraft = "";
        } else if (event.ragWarning) {
          // Preserve draft when RAG learning ingestion failed so admin can retry
          nextRagSync = "rag_failed";
        } else {
          nextRagSync = "idle";
          nextAdminDraft = "";
        }
      }

      return {
        byMessageId: {
          ...state.byMessageId,
          [event.messageId]: {
            adminDraft: nextAdminDraft,
            committedReaction:
              event.signal === "like" || event.signal === "dislike"
                ? event.signal
                : current.committedReaction,
            ragSync: nextRagSync,
            request: {
              message: event.successMessage,
              status: "success",
            },
          },
        },
      };
    }

    case "SUBMIT_FAILED": {
      const current = getOrCreateMessageFeedbackItem(state, event.messageId);
      return {
        byMessageId: {
          ...state.byMessageId,
          [event.messageId]: {
            ...current,
            request: {
              message: event.errorMessage,
              status: "error",
            },
          },
        },
      };
    }
  }
}
