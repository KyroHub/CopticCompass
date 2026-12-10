import { describe, expect, it } from "vitest";

import {
  createInitialShenuteFeedbackMachineState,
  isShenuteMessageFeedbackPending,
  reduceShenuteFeedbackMachineState,
} from "./shenuteFeedbackMachine";

describe("shenuteFeedbackMachine", () => {
  it("blocks concurrent feedback submissions while pending and commits reactions on success", () => {
    let state = createInitialShenuteFeedbackMachineState();

    state = reduceShenuteFeedbackMachineState(state, {
      messageId: "msg-1",
      pendingMessage: "Saving...",
      type: "SUBMIT_STARTED",
    });
    expect(isShenuteMessageFeedbackPending(state, "msg-1")).toBe(true);

    // Concurrent click while pending is ignored
    const duplicate = reduceShenuteFeedbackMachineState(state, {
      messageId: "msg-1",
      pendingMessage: "Saving again...",
      type: "SUBMIT_STARTED",
    });
    expect(duplicate).toBe(state);

    state = reduceShenuteFeedbackMachineState(state, {
      messageId: "msg-1",
      ragIngested: false,
      ragWarning: false,
      signal: "like",
      successMessage: "Saved.",
      type: "SUBMIT_SUCCEEDED",
    });
    expect(state.byMessageId["msg-1"]).toMatchObject({
      committedReaction: "like",
      request: {
        message: "Saved.",
        status: "success",
      },
    });
  });

  it("preserves adminDraft when RAG ingestion warns/fails so the admin can retry without retyping", () => {
    let state = createInitialShenuteFeedbackMachineState();
    state = reduceShenuteFeedbackMachineState(state, {
      draft: "Use Bohairic ⳳⲉⲛ here.",
      messageId: "msg-2",
      type: "ADMIN_DRAFT_UPDATED",
    });
    state = reduceShenuteFeedbackMachineState(state, {
      messageId: "msg-2",
      pendingMessage: "Saving...",
      type: "SUBMIT_STARTED",
    });
    state = reduceShenuteFeedbackMachineState(state, {
      messageId: "msg-2",
      ragIngested: false,
      ragWarning: true,
      signal: "admin_feedback",
      successMessage: "Saved. Learning sync delayed.",
      type: "SUBMIT_SUCCEEDED",
    });

    expect(state.byMessageId["msg-2"]?.adminDraft).toBe(
      "Use Bohairic ⳳⲉⲛ here.",
    );
    expect(state.byMessageId["msg-2"]?.ragSync).toBe("rag_failed");

    // Retry succeeds with ragIngested: true -> clears draft
    state = reduceShenuteFeedbackMachineState(state, {
      messageId: "msg-2",
      pendingMessage: "Saving...",
      type: "SUBMIT_STARTED",
    });
    state = reduceShenuteFeedbackMachineState(state, {
      messageId: "msg-2",
      ragIngested: true,
      ragWarning: false,
      signal: "admin_feedback",
      successMessage: "Saved and added to RAG.",
      type: "SUBMIT_SUCCEEDED",
    });
    expect(state.byMessageId["msg-2"]?.adminDraft).toBe("");
    expect(state.byMessageId["msg-2"]?.ragSync).toBe("ingested");
  });
});
