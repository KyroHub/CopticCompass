import { describe, expect, it } from "vitest";

import {
  createInitialShenuteIntakeState,
  createInitialShenuteServerTurnState,
  getConfiguredHuggingFaceFallbacks,
  isShenuteAbortError,
  reduceShenuteIntakeState,
  reduceShenuteServerTurnState,
} from "./shenuteTurnMachine";

describe("Shenute client intake & streaming turn state machine", () => {
  it("models attachment -> OCR extraction -> streaming -> settle and blocks double-Enter duplicate submissions", () => {
    const file = new File(["scan"], "bohairic.png", { type: "image/png" });
    let state = createInitialShenuteIntakeState();

    state = reduceShenuteIntakeState(state, {
      attachment: {
        file,
        previewUrl: "blob:preview-1",
        source: "upload",
      },
      type: "ATTACHMENT_SELECTED",
    });
    expect(state.phase).toBe("editing");

    state = reduceShenuteIntakeState(state, {
      hasImage: true,
      type: "SUBMIT_STARTED",
    });
    expect(state.phase).toBe("extracting_ocr");
    const activeTurnEpoch = state.turnEpoch;

    // Rapid second Enter before OCR completes is rejected
    const duplicateSubmit = reduceShenuteIntakeState(state, {
      hasImage: true,
      type: "SUBMIT_STARTED",
    });
    expect(duplicateSubmit).toBe(state);

    // OCR succeeds -> streaming_response
    state = reduceShenuteIntakeState(state, {
      turnEpoch: activeTurnEpoch,
      type: "OCR_SUCCEEDED",
    });
    expect(state.phase).toBe("streaming_response");

    // Stream settles -> clean editing state with cleared attachment
    state = reduceShenuteIntakeState(state, {
      turnEpoch: activeTurnEpoch,
      type: "STREAM_SETTLED",
    });
    expect(state).toMatchObject({
      attachment: null,
      ocrError: null,
      phase: "editing",
    });
  });

  it("preserves attachment on OCR failure for retry and transitions cleanly without false errors on user cancellation", () => {
    const file = new File(["scan"], "folio.png", { type: "image/png" });
    let state = reduceShenuteIntakeState(createInitialShenuteIntakeState(), {
      attachment: {
        file,
        previewUrl: "blob:preview-2",
        source: "upload",
      },
      type: "ATTACHMENT_SELECTED",
    });

    state = reduceShenuteIntakeState(state, {
      hasImage: true,
      type: "SUBMIT_STARTED",
    });
    const firstEpoch = state.turnEpoch;

    // Failure returns to editing with attachment preserved for immediate retry
    state = reduceShenuteIntakeState(state, {
      errorMessage: "OCR service unavailable.",
      turnEpoch: firstEpoch,
      type: "OCR_FAILED",
    });
    expect(state.phase).toBe("editing");
    if (state.phase === "editing") {
      expect(state.attachment?.file).toBe(file);
      expect(state.ocrError).toBe("OCR service unavailable.");
    }

    // Retry and then user-cancel mid-OCR: clears ocrError and ignores late OCR failure
    state = reduceShenuteIntakeState(state, {
      hasImage: true,
      type: "SUBMIT_STARTED",
    });
    const retryEpoch = state.turnEpoch;

    state = reduceShenuteIntakeState(state, {
      type: "TURN_CANCELLED",
    });
    expect(state).toMatchObject({
      ocrError: null,
      phase: "editing",
    });

    const afterLateOcrFailure = reduceShenuteIntakeState(state, {
      errorMessage: "Should not appear after cancel",
      turnEpoch: retryEpoch,
      type: "OCR_FAILED",
    });
    expect(afterLateOcrFailure).toBe(state);
  });

  it("rejects duplicate camera opens and invalidates stale getUserMedia epochs when closed early", () => {
    let state = createInitialShenuteIntakeState();
    state = reduceShenuteIntakeState(state, { type: "CAMERA_OPEN_STARTED" });
    expect(state.phase).toBe("camera_opening");
    const firstCameraEpoch = state.cameraEpoch;

    // Second click while getUserMedia is pending is a no-op
    expect(
      reduceShenuteIntakeState(state, { type: "CAMERA_OPEN_STARTED" }),
    ).toBe(state);

    // User closes camera before getUserMedia resolves
    state = reduceShenuteIntakeState(state, { type: "CAMERA_CLOSED" });
    expect(state.phase).toBe("editing");
    expect(state.cameraEpoch).toBe(firstCameraEpoch + 1);

    // Stale getUserMedia resolution is rejected so caller stops tracks immediately
    const afterStaleOpen = reduceShenuteIntakeState(state, {
      cameraEpoch: firstCameraEpoch,
      type: "CAMERA_OPEN_SUCCEEDED",
    });
    expect(afterStaleOpen).toBe(state);
  });
});

describe("Shenute server RAG, streaming & provider fallback state machine", () => {
  it("walks HF 429 through Gemini -> OpenRouter -> 429 rate_limited when fallbacks fail", () => {
    const availableFallbacks = getConfiguredHuggingFaceFallbacks({
      hasGemini: true,
      hasOpenRouter: true,
    });
    expect(availableFallbacks).toEqual(["gemini", "openrouter"]);

    let state = createInitialShenuteServerTurnState("hf");
    expect(state.phase).toBe("retrieving_rag");

    state = reduceShenuteServerTurnState(state, { type: "RAG_COMPLETED" });
    expect(state).toEqual({ phase: "invoking_primary", provider: "hf" });

    state = reduceShenuteServerTurnState(state, {
      availableFallbacks,
      isRateLimited: true,
      type: "PRIMARY_FAILED",
    });
    expect(state).toEqual({
      attemptedFallbacks: ["gemini"],
      fallbackProvider: "gemini",
      phase: "invoking_fallback",
      primaryProvider: "hf",
    });

    state = reduceShenuteServerTurnState(state, {
      availableFallbacks,
      type: "FALLBACK_FAILED",
    });
    expect(state).toEqual({
      attemptedFallbacks: ["gemini", "openrouter"],
      fallbackProvider: "openrouter",
      phase: "invoking_fallback",
      primaryProvider: "hf",
    });

    state = reduceShenuteServerTurnState(state, {
      availableFallbacks,
      type: "FALLBACK_FAILED",
    });
    expect(state).toEqual({
      errorCode: "rate_limited",
      phase: "failed",
      status: 429,
    });
  });

  it("transitions cleanly to cancelled on AbortController abort at any server phase", () => {
    let state = createInitialShenuteServerTurnState("thoth");
    state = reduceShenuteServerTurnState(state, { type: "ABORTED" });
    expect(state).toEqual({ phase: "cancelled" });

    const abortErr = Object.assign(new Error("The operation was aborted."), {
      name: "AbortError",
    });
    expect(isShenuteAbortError(abortErr)).toBe(true);
    expect(isShenuteAbortError(new Error("500 upstream failure"))).toBe(false);
  });
});
