import { describe, expect, it } from "vitest";

import type { ChatMessageLike } from "@/features/shenute/shared";

import {
  createInitialShenuteSessionMachineState,
  getPersistableShenuteHistoryMessages,
  reduceShenuteSessionMachineState,
} from "./shenuteSessionMachine";

describe("shenuteSessionMachine", () => {
  it("prevents an in-flight autosave for Session A from overwriting Session B after a session switch", () => {
    let state = createInitialShenuteSessionMachineState("session-a");
    state = reduceShenuteSessionMachineState(state, {
      type: "RESTORE_STARTED",
    });
    state = reduceShenuteSessionMachineState(state, {
      requestEpoch: state.requestEpoch,
      restoredSessionId: "session-a",
      type: "RESTORE_COMPLETED",
    });

    // Autosave begins for session-a
    const saveEpoch = state.requestEpoch;
    state = reduceShenuteSessionMachineState(state, {
      sessionId: "session-a",
      type: "SAVE_STARTED",
    });

    // User switches to session-b while session-a's autosave is still in flight
    state = reduceShenuteSessionMachineState(state, {
      targetSessionId: "session-b",
      type: "SWITCH_STARTED",
    });
    const switchEpoch = state.requestEpoch;
    state = reduceShenuteSessionMachineState(state, {
      loadedSessionId: "session-b",
      requestEpoch: switchEpoch,
      type: "SWITCH_COMPLETED",
    });
    expect(state.sessionId).toBe("session-b");
    expect(state.activeSessionId).toBe("session-b");

    // Late autosave completion for session-a must NOT reset sessionId back to session-a
    state = reduceShenuteSessionMachineState(state, {
      persistedSessionId: "session-a",
      requestEpoch: saveEpoch,
      savedSessionId: "session-a",
      type: "SAVE_COMPLETED",
    });
    expect(state.sessionId).toBe("session-b");
    expect(state.activeSessionId).toBe("session-b");
  });

  it("discards out-of-order session-switch responses via requestEpoch and protects pre-restore user turns", () => {
    let state = createInitialShenuteSessionMachineState("draft-session");
    state = reduceShenuteSessionMachineState(state, {
      type: "RESTORE_STARTED",
    });
    const restoreEpoch = state.requestEpoch;

    // User begins a local turn before initial restore finishes
    state = reduceShenuteSessionMachineState(state, {
      type: "LOCAL_TURN_RECORDED",
    });
    state = reduceShenuteSessionMachineState(state, {
      requestEpoch: restoreEpoch,
      restoredSessionId: "old-remote-session",
      type: "RESTORE_COMPLETED",
    });
    expect(state.hasRestoredHistory).toBe(true);
    expect(state.sessionId).toBe("draft-session");
    expect(state.activeSessionId).toBeNull();

    // Rapidly clicking session-1 then session-2
    state = reduceShenuteSessionMachineState(state, {
      targetSessionId: "session-1",
      type: "SWITCH_STARTED",
    });
    const epoch1 = state.requestEpoch;

    state = reduceShenuteSessionMachineState(state, {
      targetSessionId: "session-2",
      type: "SWITCH_STARTED",
    });
    const epoch2 = state.requestEpoch;

    state = reduceShenuteSessionMachineState(state, {
      loadedSessionId: "session-2",
      requestEpoch: epoch2,
      type: "SWITCH_COMPLETED",
    });
    const afterStaleSession1 = reduceShenuteSessionMachineState(state, {
      loadedSessionId: "session-1",
      requestEpoch: epoch1,
      type: "SWITCH_COMPLETED",
    });
    expect(afterStaleSession1.sessionId).toBe("session-2");
  });

  it("excludes cancelled/truncated assistant messages from history persistence until regenerated", () => {
    let state = createInitialShenuteSessionMachineState("session-1");
    state = reduceShenuteSessionMachineState(state, {
      assistantMessageId: "assistant-truncated-1",
      type: "ASSISTANT_TURN_CANCELLED",
    });

    const messages: ChatMessageLike[] = [
      { content: "Translate ⳳⲉⲛ", id: "user-1", role: "user" },
      {
        content: "In Bohairic, ⳳⲉⲛ means...",
        id: "assistant-truncated-1",
        role: "assistant",
      },
    ];

    expect(
      getPersistableShenuteHistoryMessages(
        messages,
        state.cancelledAssistantMessageIds,
      ),
    ).toEqual([{ content: "Translate ⳳⲉⲛ", id: "user-1", role: "user" }]);

    // Regenerating that assistant turn removes it from the cancelled exclusion set
    state = reduceShenuteSessionMachineState(state, {
      assistantMessageId: "assistant-truncated-1",
      type: "ASSISTANT_TURN_REGENERATED",
    });
    expect(
      getPersistableShenuteHistoryMessages(
        messages,
        state.cancelledAssistantMessageIds,
      ),
    ).toHaveLength(2);
  });
});
