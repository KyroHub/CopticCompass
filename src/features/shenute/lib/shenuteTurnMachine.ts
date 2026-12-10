import type { ShenuteProvider } from "@/features/shenute/shared";

export type ShenuteImageAttachmentSource = "camera" | "upload";

type ShenuteStagedAttachment = {
  file: File;
  previewUrl: string | null;
  source: ShenuteImageAttachmentSource;
};

export type ShenuteIntakeState =
  | {
      attachment: ShenuteStagedAttachment | null;
      cameraEpoch: number;
      cameraError: string | null;
      ocrError: string | null;
      phase: "editing";
      turnEpoch: number;
    }
  | {
      attachment: ShenuteStagedAttachment | null;
      cameraEpoch: number;
      phase: "camera_opening";
      turnEpoch: number;
    }
  | {
      attachment: ShenuteStagedAttachment | null;
      cameraEpoch: number;
      cameraError: string | null;
      phase: "camera_live";
      turnEpoch: number;
    }
  | {
      attachment: ShenuteStagedAttachment | null;
      cameraEpoch: number;
      phase: "camera_capturing";
      turnEpoch: number;
    }
  | {
      attachment: ShenuteStagedAttachment;
      cameraEpoch: number;
      phase: "extracting_ocr";
      turnEpoch: number;
    }
  | {
      cameraEpoch: number;
      phase: "streaming_response";
      turnEpoch: number;
    };

export type ShenuteIntakeEvent =
  | { type: "CAMERA_OPEN_STARTED" }
  | { cameraEpoch: number; type: "CAMERA_OPEN_SUCCEEDED" }
  | {
      cameraEpoch: number;
      errorMessage: string;
      type: "CAMERA_OPEN_FAILED";
    }
  | { type: "CAMERA_CAPTURE_STARTED" }
  | {
      attachment: ShenuteStagedAttachment;
      cameraEpoch: number;
      type: "CAMERA_CAPTURE_SUCCEEDED";
    }
  | {
      cameraEpoch: number;
      errorMessage: string;
      type: "CAMERA_CAPTURE_FAILED";
    }
  | { type: "CAMERA_CLOSED" }
  | {
      attachment: ShenuteStagedAttachment;
      type: "ATTACHMENT_SELECTED";
    }
  | { type: "ATTACHMENT_CLEARED" }
  | { type: "OCR_ERROR_CLEARED" }
  | { hasImage: boolean; type: "SUBMIT_STARTED" }
  | { turnEpoch: number; type: "OCR_SUCCEEDED" }
  | {
      errorMessage: string;
      turnEpoch: number;
      type: "OCR_FAILED";
    }
  | { turnEpoch: number; type: "STREAM_SETTLED" }
  | { type: "TURN_CANCELLED" }
  | { type: "WORKSPACE_RESET" };

type ShenuteFallbackProvider = "gemini" | "openrouter";

export type ShenuteServerTurnState =
  | {
      phase: "retrieving_rag";
      provider: ShenuteProvider;
    }
  | {
      phase: "invoking_primary";
      provider: ShenuteProvider;
    }
  | {
      attemptedFallbacks: ShenuteFallbackProvider[];
      fallbackProvider: ShenuteFallbackProvider;
      phase: "invoking_fallback";
      primaryProvider: "hf";
    }
  | {
      activeProvider: ShenuteProvider;
      phase: "streaming";
      usedFallback: boolean;
    }
  | {
      phase: "cancelled";
    }
  | {
      errorCode: "external_service_unavailable" | "rate_limited";
      phase: "failed";
      status: 429 | 500 | 503;
    };

type ShenuteServerTurnEvent =
  | { type: "ABORTED" }
  | { type: "RAG_COMPLETED" }
  | { type: "PRIMARY_STREAM_READY" }
  | {
      availableFallbacks: readonly ShenuteFallbackProvider[];
      isRateLimited: boolean;
      type: "PRIMARY_FAILED";
    }
  | { type: "FALLBACK_STREAM_READY" }
  | {
      availableFallbacks: readonly ShenuteFallbackProvider[];
      type: "FALLBACK_FAILED";
    };

export function isShenuteAbortError(
  error: unknown,
  abortSignal?: AbortSignal,
): boolean {
  if (abortSignal?.aborted) {
    return true;
  }

  if (!error || typeof error !== "object") {
    return false;
  }

  const candidate = error as {
    cause?: unknown;
    code?: unknown;
    message?: unknown;
    name?: unknown;
  };

  if (
    candidate.name === "AbortError" ||
    candidate.code === "ABORT_ERR" ||
    candidate.code === 20
  ) {
    return true;
  }

  if (
    typeof candidate.message === "string" &&
    /\b(?:operation was aborted|request was aborted|bodystreambuffer was aborted|aborted by user|user aborted)\b/i.test(
      candidate.message,
    )
  ) {
    return true;
  }

  if (candidate.cause && candidate.cause !== error) {
    return isShenuteAbortError(candidate.cause);
  }

  return false;
}

export function createInitialShenuteIntakeState(): ShenuteIntakeState {
  return {
    attachment: null,
    cameraEpoch: 0,
    cameraError: null,
    ocrError: null,
    phase: "editing",
    turnEpoch: 0,
  };
}

function getCurrentAttachment(
  state: ShenuteIntakeState,
): ShenuteStagedAttachment | null {
  return state.phase === "streaming_response" ? null : state.attachment;
}

export function reduceShenuteIntakeState(
  state: ShenuteIntakeState,
  event: ShenuteIntakeEvent,
): ShenuteIntakeState {
  switch (event.type) {
    case "CAMERA_OPEN_STARTED": {
      if (
        state.phase === "camera_opening" ||
        state.phase === "camera_live" ||
        state.phase === "camera_capturing" ||
        state.phase === "extracting_ocr" ||
        state.phase === "streaming_response"
      ) {
        return state;
      }

      return {
        attachment: state.attachment,
        cameraEpoch: state.cameraEpoch + 1,
        phase: "camera_opening",
        turnEpoch: state.turnEpoch,
      };
    }

    case "CAMERA_OPEN_SUCCEEDED": {
      if (
        state.phase !== "camera_opening" ||
        state.cameraEpoch !== event.cameraEpoch
      ) {
        return state;
      }

      return {
        attachment: state.attachment,
        cameraEpoch: state.cameraEpoch,
        cameraError: null,
        phase: "camera_live",
        turnEpoch: state.turnEpoch,
      };
    }

    case "CAMERA_OPEN_FAILED": {
      if (
        state.phase !== "camera_opening" ||
        state.cameraEpoch !== event.cameraEpoch
      ) {
        return state;
      }

      return {
        attachment: state.attachment,
        cameraEpoch: state.cameraEpoch,
        cameraError: event.errorMessage,
        ocrError: null,
        phase: "editing",
        turnEpoch: state.turnEpoch,
      };
    }

    case "CAMERA_CAPTURE_STARTED": {
      if (state.phase !== "camera_live") {
        return state;
      }

      return {
        attachment: state.attachment,
        cameraEpoch: state.cameraEpoch,
        phase: "camera_capturing",
        turnEpoch: state.turnEpoch,
      };
    }

    case "CAMERA_CAPTURE_SUCCEEDED": {
      if (
        state.phase !== "camera_capturing" ||
        state.cameraEpoch !== event.cameraEpoch
      ) {
        return state;
      }

      return {
        attachment: event.attachment,
        cameraEpoch: state.cameraEpoch + 1,
        cameraError: null,
        ocrError: null,
        phase: "editing",
        turnEpoch: state.turnEpoch,
      };
    }

    case "CAMERA_CAPTURE_FAILED": {
      if (
        (state.phase !== "camera_capturing" && state.phase !== "camera_live") ||
        state.cameraEpoch !== event.cameraEpoch
      ) {
        return state;
      }

      return {
        attachment: state.attachment,
        cameraEpoch: state.cameraEpoch,
        cameraError: event.errorMessage,
        phase: "camera_live",
        turnEpoch: state.turnEpoch,
      };
    }

    case "CAMERA_CLOSED": {
      if (
        state.phase === "extracting_ocr" ||
        state.phase === "streaming_response"
      ) {
        return {
          ...state,
          cameraEpoch: state.cameraEpoch + 1,
        };
      }

      return {
        attachment: getCurrentAttachment(state),
        cameraEpoch: state.cameraEpoch + 1,
        cameraError: null,
        ocrError: state.phase === "editing" ? state.ocrError : null,
        phase: "editing",
        turnEpoch: state.turnEpoch,
      };
    }

    case "ATTACHMENT_SELECTED": {
      if (
        state.phase === "extracting_ocr" ||
        state.phase === "streaming_response"
      ) {
        return state;
      }

      return {
        attachment: event.attachment,
        cameraEpoch: state.cameraEpoch + 1,
        cameraError: null,
        ocrError: null,
        phase: "editing",
        turnEpoch: state.turnEpoch,
      };
    }

    case "ATTACHMENT_CLEARED": {
      if (state.phase === "streaming_response") {
        return state;
      }

      return {
        attachment: null,
        cameraEpoch: state.cameraEpoch,
        cameraError: null,
        ocrError: null,
        phase: "editing",
        turnEpoch:
          state.phase === "extracting_ocr"
            ? state.turnEpoch + 1
            : state.turnEpoch,
      };
    }

    case "OCR_ERROR_CLEARED": {
      if (state.phase !== "editing" || state.ocrError === null) {
        return state;
      }

      return {
        ...state,
        ocrError: null,
      };
    }

    case "SUBMIT_STARTED": {
      if (state.phase !== "editing") {
        return state;
      }

      const nextTurnEpoch = state.turnEpoch + 1;
      if (event.hasImage && state.attachment) {
        return {
          attachment: state.attachment,
          cameraEpoch: state.cameraEpoch,
          phase: "extracting_ocr",
          turnEpoch: nextTurnEpoch,
        };
      }

      return {
        cameraEpoch: state.cameraEpoch,
        phase: "streaming_response",
        turnEpoch: nextTurnEpoch,
      };
    }

    case "OCR_SUCCEEDED": {
      if (
        state.phase !== "extracting_ocr" ||
        state.turnEpoch !== event.turnEpoch
      ) {
        return state;
      }

      return {
        cameraEpoch: state.cameraEpoch,
        phase: "streaming_response",
        turnEpoch: state.turnEpoch,
      };
    }

    case "OCR_FAILED": {
      if (
        state.phase !== "extracting_ocr" ||
        state.turnEpoch !== event.turnEpoch
      ) {
        return state;
      }

      return {
        attachment: state.attachment,
        cameraEpoch: state.cameraEpoch,
        cameraError: null,
        ocrError: event.errorMessage,
        phase: "editing",
        turnEpoch: state.turnEpoch,
      };
    }

    case "STREAM_SETTLED": {
      if (
        state.phase !== "streaming_response" ||
        state.turnEpoch !== event.turnEpoch
      ) {
        return state;
      }

      return {
        attachment: null,
        cameraEpoch: state.cameraEpoch,
        cameraError: null,
        ocrError: null,
        phase: "editing",
        turnEpoch: state.turnEpoch,
      };
    }

    case "TURN_CANCELLED": {
      const preservedAttachment = getCurrentAttachment(state);

      return {
        attachment: preservedAttachment,
        cameraEpoch: state.cameraEpoch,
        cameraError: null,
        ocrError: null,
        phase: "editing",
        turnEpoch: state.turnEpoch + 1,
      };
    }

    case "WORKSPACE_RESET": {
      return {
        attachment: null,
        cameraEpoch: state.cameraEpoch + 1,
        cameraError: null,
        ocrError: null,
        phase: "editing",
        turnEpoch: state.turnEpoch + 1,
      };
    }
  }
}

export function getConfiguredHuggingFaceFallbacks(options: {
  hasGemini: boolean;
  hasOpenRouter: boolean;
}): ShenuteFallbackProvider[] {
  const fallbacks: ShenuteFallbackProvider[] = [];
  if (options.hasGemini) {
    fallbacks.push("gemini");
  }
  if (options.hasOpenRouter) {
    fallbacks.push("openrouter");
  }
  return fallbacks;
}

export function createInitialShenuteServerTurnState(
  provider: ShenuteProvider,
): ShenuteServerTurnState {
  return {
    phase: "retrieving_rag",
    provider,
  };
}

export function reduceShenuteServerTurnState(
  state: ShenuteServerTurnState,
  event: ShenuteServerTurnEvent,
): ShenuteServerTurnState {
  if (event.type === "ABORTED") {
    return { phase: "cancelled" };
  }

  switch (state.phase) {
    case "retrieving_rag": {
      if (event.type !== "RAG_COMPLETED") {
        return state;
      }

      return {
        phase: "invoking_primary",
        provider: state.provider,
      };
    }

    case "invoking_primary": {
      if (event.type === "PRIMARY_STREAM_READY") {
        return {
          activeProvider: state.provider,
          phase: "streaming",
          usedFallback: false,
        };
      }

      if (event.type !== "PRIMARY_FAILED") {
        return state;
      }

      if (state.provider === "hf" && event.isRateLimited) {
        const firstFallback = event.availableFallbacks[0];
        if (firstFallback) {
          return {
            attemptedFallbacks: [firstFallback],
            fallbackProvider: firstFallback,
            phase: "invoking_fallback",
            primaryProvider: "hf",
          };
        }

        return {
          errorCode: "rate_limited",
          phase: "failed",
          status: 429,
        };
      }

      return {
        errorCode: event.isRateLimited
          ? "rate_limited"
          : "external_service_unavailable",
        phase: "failed",
        status: event.isRateLimited ? 429 : 500,
      };
    }

    case "invoking_fallback": {
      if (event.type === "FALLBACK_STREAM_READY") {
        return {
          activeProvider: state.fallbackProvider,
          phase: "streaming",
          usedFallback: true,
        };
      }

      if (event.type !== "FALLBACK_FAILED") {
        return state;
      }

      const nextFallback = event.availableFallbacks.find(
        (candidate) => !state.attemptedFallbacks.includes(candidate),
      );
      if (nextFallback) {
        return {
          attemptedFallbacks: [...state.attemptedFallbacks, nextFallback],
          fallbackProvider: nextFallback,
          phase: "invoking_fallback",
          primaryProvider: "hf",
        };
      }

      return {
        errorCode: "rate_limited",
        phase: "failed",
        status: 429,
      };
    }

    case "streaming":
    case "cancelled":
    case "failed":
      return state;
  }
}
