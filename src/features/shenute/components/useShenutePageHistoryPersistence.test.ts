import { describe, expect, it, vi } from "vitest";

import type { SavedChatSession } from "@/features/shenute/lib/client/shenuteClientApi";

import {
  applyShenutePageHistorySaveResult,
  applyShenutePageRestoredHistoryPayload,
  restoreShenutePageHandoffPayload,
} from "./useShenutePageHistoryPersistence";

function buildSaveResultState() {
  return {
    setActiveSessionId: vi.fn(),
    setAutosaveStatus: vi.fn(),
    setLastSavedMessageSignature: vi.fn(),
    setSessions: vi.fn(),
    setTemporaryHistoryActionStatus: vi.fn(),
    shenuteSessionIdRef: { current: "old-session" },
  };
}

function buildRestoreState() {
  return {
    scrollTranscriptToBottom: vi.fn(),
    setActiveSessionId: vi.fn(),
    setHandoffPageContext: vi.fn(),
    setIsTranscriptAtBottom: vi.fn(),
    setLastSavedMessageSignature: vi.fn(),
    setMessages: vi.fn(),
    setSessions: vi.fn(),
    shenuteSessionIdRef: { current: "old-session" },
  };
}

describe("Shenute page history persistence helpers", () => {
  it("applies successful history saves to session state and signatures", () => {
    const sessions: SavedChatSession[] = [
      {
        id: "session-2",
        title: "Latest question",
        updated_at: "2026-01-01T00:00:00.000Z",
      },
    ];
    const state = buildSaveResultState();

    expect(
      applyShenutePageHistorySaveResult({
        autosaveStatusMessage: "Saved automatically.",
        failureMessage: "Save failed.",
        result: {
          sessionId: "session-2",
          sessions,
          success: true,
        },
        savedSignature: "new-signature",
        successStatusMessage: "Saved.",
        ...state,
      }),
    ).toBe(true);

    expect(state.shenuteSessionIdRef.current).toBe("session-2");
    expect(state.setLastSavedMessageSignature).toHaveBeenCalledWith(
      "new-signature",
    );
    expect(state.setActiveSessionId).toHaveBeenCalledWith("session-2");
    expect(state.setSessions).toHaveBeenCalledWith(sessions);
    expect(state.setAutosaveStatus).toHaveBeenCalledWith(
      "Saved automatically.",
    );
    expect(state.setTemporaryHistoryActionStatus).toHaveBeenCalledWith(
      "Saved.",
    );
  });

  it("reports failed history saves without mutating saved refs", () => {
    const state = buildSaveResultState();

    expect(
      applyShenutePageHistorySaveResult({
        autosaveStatusMessage: "Saved automatically.",
        failureMessage: "Save failed.",
        result: {
          success: false,
        },
        savedSignature: "new-signature",
        ...state,
      }),
    ).toBe(false);

    expect(state.shenuteSessionIdRef.current).toBe("old-session");
    expect(state.setLastSavedMessageSignature).not.toHaveBeenCalled();
    expect(state.setActiveSessionId).not.toHaveBeenCalled();
    expect(state.setSessions).not.toHaveBeenCalled();
    expect(state.setAutosaveStatus).not.toHaveBeenCalled();
    expect(state.setTemporaryHistoryActionStatus).toHaveBeenCalledWith(
      "Save failed.",
    );
  });

  it("discards stale autosave completions when shenuteSessionIdRef moved to another session", () => {
    const state = buildSaveResultState();
    state.shenuteSessionIdRef.current = "session-b";

    expect(
      applyShenutePageHistorySaveResult({
        autosaveStatusMessage: "Saved automatically.",
        expectedSessionId: "session-a",
        failureMessage: "Save failed.",
        result: {
          sessionId: "session-a",
          sessions: [],
          success: true,
        },
        savedSignature: "stale-sig",
        ...state,
      }),
    ).toBe(false);

    expect(state.shenuteSessionIdRef.current).toBe("session-b");
    expect(state.setActiveSessionId).not.toHaveBeenCalled();
    expect(state.setLastSavedMessageSignature).not.toHaveBeenCalled();
  });

  it("restores a handoff payload into the full-page chat workspace", () => {
    const frameCallbacks: FrameRequestCallback[] = [];
    const requestAnimationFrame = vi.fn((callback: FrameRequestCallback) => {
      frameCallbacks.push(callback);
      return 1;
    });
    const setHasRestoredHistory = vi.fn();
    const setInferenceProvider = vi.fn();
    const state = buildRestoreState();
    const pageContext = {
      excerpt: "Current page excerpt",
      path: "/en/grammar",
      title: "Grammar | Coptic Compass",
      url: "https://www.copticcompass.com/en/grammar",
    };

    expect(
      restoreShenutePageHandoffPayload({
        createSessionId: () => "new-session",
        handoffPayload: {
          createdAt: "2026-01-01T00:00:00.000Z",
          inferenceProvider: "gemini_nmt",
          messages: [{ content: "Explain this", id: "user-1", role: "user" }],
          pageContext,
          source: "floating",
        },
        requestAnimationFrame,
        setHasRestoredHistory,
        setInferenceProvider,
        ...state,
      }),
    ).toBe(true);

    expect(setInferenceProvider).toHaveBeenCalledWith("gemini_nmt");
    expect(state.setHandoffPageContext).toHaveBeenCalledWith(pageContext);
    expect(state.setMessages).toHaveBeenCalledWith([
      expect.objectContaining({ id: "user-1", role: "user" }),
    ]);
    expect(state.setLastSavedMessageSignature).toHaveBeenCalledWith("[]");
    expect(state.setActiveSessionId).toHaveBeenCalledWith(null);
    expect(state.shenuteSessionIdRef.current).toBe("new-session");
    expect(state.setIsTranscriptAtBottom).toHaveBeenCalledWith(true);
    expect(setHasRestoredHistory).toHaveBeenCalledWith(true);

    frameCallbacks[0]?.(0);
    expect(state.scrollTranscriptToBottom).toHaveBeenCalledWith("auto");
  });

  it("normalizes restored history payloads and scrolls to restored messages", () => {
    const frameCallbacks: FrameRequestCallback[] = [];
    const requestAnimationFrame = vi.fn((callback: FrameRequestCallback) => {
      frameCallbacks.push(callback);
      return 1;
    });
    const state = buildRestoreState();
    const sessions: SavedChatSession[] = [
      {
        id: "session-1",
        title: "A saved session",
        updated_at: "2026-01-01T00:00:00.000Z",
      },
    ];

    expect(
      applyShenutePageRestoredHistoryPayload({
        payload: {
          messages: [
            { content: "Stale question", id: "user-1", role: "user" },
            { content: "Saved question", id: "user-1", role: "user" },
            { content: "Saved answer", id: "   ", role: "assistant" },
          ],
          sessionId: "session-1",
          sessions,
          success: true,
        },
        requestAnimationFrame,
        ...state,
      }),
    ).toBe(true);

    expect(state.setSessions).toHaveBeenCalledWith(sessions);
    expect(state.setActiveSessionId).toHaveBeenCalledWith("session-1");
    expect(state.shenuteSessionIdRef.current).toBe("session-1");
    expect(state.setHandoffPageContext).toHaveBeenCalledWith(null);
    expect(state.setLastSavedMessageSignature).toHaveBeenCalledWith(
      expect.stringContaining("Saved question"),
    );
    expect(state.setMessages).toHaveBeenCalledWith([
      { content: "Saved question", id: "user-1", role: "user" },
      { content: "Saved answer", id: "message-2", role: "assistant" },
    ]);
    expect(state.setIsTranscriptAtBottom).toHaveBeenCalledWith(true);

    frameCallbacks[0]?.(0);
    expect(state.scrollTranscriptToBottom).toHaveBeenCalledWith("auto");
  });
});
