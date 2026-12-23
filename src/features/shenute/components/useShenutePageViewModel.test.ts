import { describe, expect, it } from "vitest";

import type { ChatMessageLike } from "@/features/shenute/shared";

import { SHENUTE_COPY } from "./shenuteCopy";
import {
  getShenutePageComposerViewModel,
  getShenutePageHandoffContextLabel,
  getShenutePageHistoryViewModel,
  getShenutePageMessageSignature,
  hasShenutePageUnsavedConversationChanges,
  shouldExpandShenutePageUtilityChrome,
  shouldSubmitShenutePromptKeyDown,
} from "./useShenutePageViewModel";

const copy = SHENUTE_COPY.en;

describe("Shenute page view model helpers", () => {
  it("computes composer submission eligibility and image size labels", () => {
    const image = { name: "folio.png", size: 2048 } as File;

    expect(
      getShenutePageComposerViewModel({
        copy,
        inputValue: "  ",
        isLoading: false,
        isShenuteAccessBlocked: false,
        language: "en",
        ocrPending: true,
        selectedImage: image,
      }),
    ).toMatchObject({
      canSubmitPrompt: false,
      isComposerDisabled: true,
      selectedImageSizeLabel: "2 KB",
    });

    expect(
      getShenutePageComposerViewModel({
        copy,
        inputValue: "  Explain this word  ",
        isLoading: false,
        isShenuteAccessBlocked: false,
        language: "en",
        ocrPending: false,
        selectedImage: null,
      }),
    ).toMatchObject({
      canSubmitPrompt: true,
      isComposerDisabled: false,
      selectedImageSizeLabel: null,
    });
  });

  it("computes history status precedence, save labels, and new-conversation eligibility", () => {
    expect(
      getShenutePageHistoryViewModel({
        activeSessionId: null,
        autosaveStatus: "Autosaved.",
        copy,
        hasConversationDraft: false,
        hasUnsavedConversationChanges: true,
        historyActionStatus: null,
        isHistorySaving: false,
        isLoading: false,
        sessionsLength: 3,
        typedMessagesLength: 2,
      }),
    ).toMatchObject({
      canStartNewConversation: true,
      historyStatusMessage: copy.unsavedChanges,
      saveButtonLabel: copy.saveHistory,
      sessionCountLabel: `3 ${copy.sessionCount}`,
    });

    expect(
      getShenutePageHistoryViewModel({
        activeSessionId: "session-1",
        autosaveStatus: "Autosaved.",
        copy,
        hasConversationDraft: false,
        hasUnsavedConversationChanges: false,
        historyActionStatus: "Conversation cleared.",
        isHistorySaving: true,
        isLoading: true,
        sessionsLength: 1,
        typedMessagesLength: 0,
      }),
    ).toMatchObject({
      canStartNewConversation: true,
      historyStatusMessage: "Conversation cleared.",
      saveButtonLabel: copy.savingHistory,
    });
  });

  it("strips the site suffix from handoff context labels", () => {
    expect(
      getShenutePageHandoffContextLabel({
        excerpt: "Current excerpt",
        path: "/en/grammar",
        title: "Grammar | Coptic Compass",
        url: "https://www.copticcompass.com/en/grammar",
      }),
    ).toBe("Grammar");
    expect(
      getShenutePageHandoffContextLabel({
        excerpt: "",
        path: "/en/fallback",
        title: "   | Coptic Compass",
        url: "https://www.copticcompass.com/en/fallback",
      }),
    ).toBe("/en/fallback");
    expect(getShenutePageHandoffContextLabel(null)).toBeNull();
  });

  it("detects unsaved conversation signatures", () => {
    const messages: ChatMessageLike[] = [
      {
        content: "Saved question",
        id: "message-1",
        role: "user",
      },
    ];
    const currentMessageSignature = getShenutePageMessageSignature(messages);

    expect(
      hasShenutePageUnsavedConversationChanges({
        currentMessageSignature,
        lastSavedMessageSignature: "[]",
        typedMessagesLength: messages.length,
      }),
    ).toBe(true);
    expect(
      hasShenutePageUnsavedConversationChanges({
        currentMessageSignature,
        lastSavedMessageSignature: currentMessageSignature,
        typedMessagesLength: messages.length,
      }),
    ).toBe(false);
    expect(
      hasShenutePageUnsavedConversationChanges({
        currentMessageSignature,
        lastSavedMessageSignature: "[]",
        typedMessagesLength: 0,
      }),
    ).toBe(false);
  });

  it("expands utility chrome for blocking errors while ignoring AbortError", () => {
    const baseOptions = {
      cameraError: null,
      cameraOpen: false,
      historyActionStatus: null,
      isAnswerStylePanelOpen: false,
      isHistorySaving: false,
      isShenuteAccessBlocked: false,
      ocrError: null,
      ocrPending: false,
      requestError: null,
      sessionStatus: null,
      shenuteAccessError: null,
    };

    expect(shouldExpandShenutePageUtilityChrome(baseOptions)).toBe(false);
    expect(
      shouldExpandShenutePageUtilityChrome({
        ...baseOptions,
        ocrPending: true,
      }),
    ).toBe(true);
    expect(
      shouldExpandShenutePageUtilityChrome({
        ...baseOptions,
        requestError: new Error("Failed"),
      }),
    ).toBe(true);
    expect(
      shouldExpandShenutePageUtilityChrome({
        ...baseOptions,
        requestError: Object.assign(new Error("Aborted"), {
          name: "AbortError",
        }),
      }),
    ).toBe(false);
  });

  it("submits prompt keydown only for non-composing Enter presses", () => {
    expect(
      shouldSubmitShenutePromptKeyDown({
        isComposing: false,
        key: "Enter",
        shiftKey: false,
      }),
    ).toBe(true);
    expect(
      shouldSubmitShenutePromptKeyDown({
        isComposing: false,
        key: "Enter",
        shiftKey: true,
      }),
    ).toBe(false);
    expect(
      shouldSubmitShenutePromptKeyDown({
        isComposing: true,
        key: "Enter",
        shiftKey: false,
      }),
    ).toBe(false);
  });
});
