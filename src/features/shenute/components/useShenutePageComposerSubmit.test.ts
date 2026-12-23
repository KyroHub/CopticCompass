import { describe, expect, it, vi } from "vitest";

import { submitFloatingShenuteComposer } from "./useFloatingShenuteComposerSubmit";
import {
  submitShenutePageComposer,
  type SubmitShenutePageComposerOptions,
} from "./useShenutePageComposerSubmit";

const handoffPageContext = {
  excerpt: "Current page excerpt",
  path: "/en/grammar",
  title: "Grammar | Coptic Compass",
  url: "https://www.copticcompass.com/en/grammar",
};

function buildSubmitOptions(
  overrides: Partial<SubmitShenutePageComposerOptions> = {},
): SubmitShenutePageComposerOptions {
  return {
    accessRequiredMessage: "Please sign in to access Shenute AI.",
    clearSelectedImage: vi.fn(),
    closeOpenResponseDetails: vi.fn(),
    closeOpenUtilityDetails: vi.fn(),
    handoffPageContext,
    hasPromptContent: true,
    imageContextLabel: "[Image OCR Context]",
    inferenceProvider: "thoth",
    inputValue: "  Explain this  ",
    isComposerDisabled: false,
    isShenuteAccessBlocked: false,
    language: "en",
    noTextExtractedMessage: "No text extracted from the selected image.",
    processImage: vi.fn<
      NonNullable<SubmitShenutePageComposerOptions["processImage"]>
    >(async () => "OCR text"),
    requestAnimationFrame: vi.fn((callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    }),
    scrollTranscriptToBottom: vi.fn(),
    selectedImage: null,
    sendMessage: vi.fn(),
    setInputValue: vi.fn(),
    setIsAnswerStylePanelOpen: vi.fn(),
    setIsTranscriptAtBottom: vi.fn(),
    setIsUtilityChromeCollapsed: vi.fn(),
    setMobileUtilitySheet: vi.fn(),
    setOcrError: vi.fn(),
    setOcrPending: vi.fn(),
    setShenuteAccessError: vi.fn(),
    ...overrides,
  };
}

describe("Shenute composer submit workflows", () => {
  it("shows the access error when Shenute is blocked", async () => {
    const sendMessage = vi.fn();
    const setShenuteAccessError = vi.fn();
    const options = buildSubmitOptions({
      isShenuteAccessBlocked: true,
      sendMessage,
      setShenuteAccessError,
    });

    await expect(submitShenutePageComposer(options)).resolves.toEqual({
      reason: "access_blocked",
      submitted: false,
    });
    expect(setShenuteAccessError).toHaveBeenCalledWith(
      "Please sign in to access Shenute AI.",
    );
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("sends trimmed text with handoff context and clears composer draft state", async () => {
    const clearSelectedImage = vi.fn();
    const sendMessage = vi.fn();
    const setInputValue = vi.fn();
    const setShenuteAccessError = vi.fn();
    const options = buildSubmitOptions({
      clearSelectedImage,
      inferenceProvider: "gemini_nmt",
      sendMessage,
      setInputValue,
      setShenuteAccessError,
    });

    await expect(submitShenutePageComposer(options)).resolves.toEqual({
      pageContext: handoffPageContext,
      prompt: "Explain this",
      submitted: true,
    });
    expect(setShenuteAccessError).toHaveBeenCalledWith(null);
    expect(sendMessage).toHaveBeenCalledWith(
      { text: "Explain this" },
      {
        body: {
          inferenceProvider: "gemini_nmt",
          pageContext: handoffPageContext,
        },
      },
    );
    expect(setInputValue).toHaveBeenCalledWith("");
    expect(clearSelectedImage).toHaveBeenCalledTimes(1);
  });

  it("runs OCR with the full-page character limit before sending", async () => {
    const image = new File(["fake"], "folio.png", { type: "image/png" });
    const composeOcrPrompt = vi.fn<
      NonNullable<SubmitShenutePageComposerOptions["composeOcrPrompt"]>
    >(async () => ({
      prompt: "OCR-backed prompt",
      success: true,
    }));
    const processImage = vi.fn<
      NonNullable<SubmitShenutePageComposerOptions["processImage"]>
    >(async () => "OCR text");
    const sendMessage = vi.fn();
    const setOcrError = vi.fn();
    const setOcrPending = vi.fn();
    const options = buildSubmitOptions({
      composeOcrPrompt,
      inputValue: "  Base prompt  ",
      processImage,
      selectedImage: image,
      sendMessage,
      setOcrError,
      setOcrPending,
    });

    await expect(submitShenutePageComposer(options)).resolves.toEqual({
      pageContext: handoffPageContext,
      prompt: "OCR-backed prompt",
      submitted: true,
    });
    expect(composeOcrPrompt).toHaveBeenCalledWith({
      basePrompt: "Base prompt",
      image,
      imageContextLabel: "[Image OCR Context]",
      language: "en",
      maxOcrCharacters: 8000,
      processImage,
    });
    expect(setOcrPending.mock.calls).toEqual([[true], [false]]);
    expect(setOcrError).toHaveBeenCalledWith(null);
    expect(sendMessage).toHaveBeenCalledWith(
      { text: "OCR-backed prompt" },
      {
        body: {
          inferenceProvider: "thoth",
          pageContext: handoffPageContext,
        },
      },
    );
  });

  it("retains draft and attachment when OCR fails or extracts no text", async () => {
    const image = new File(["fake"], "folio.png", { type: "image/png" });
    const clearSelectedImage = vi.fn();
    const sendMessage = vi.fn();
    const setInputValue = vi.fn();
    const setOcrError = vi.fn();

    await expect(
      submitShenutePageComposer(
        buildSubmitOptions({
          clearSelectedImage,
          composeOcrPrompt: async () => ({
            error: "OCR failed.",
            success: false,
          }),
          selectedImage: image,
          sendMessage,
          setInputValue,
          setOcrError,
        }),
      ),
    ).resolves.toEqual({ reason: "ocr_failed", submitted: false });
    expect(setOcrError).toHaveBeenLastCalledWith("OCR failed.");

    await expect(
      submitShenutePageComposer(
        buildSubmitOptions({
          clearSelectedImage,
          composeOcrPrompt: async () => ({
            prompt: "   ",
            success: true,
          }),
          inputValue: "",
          selectedImage: image,
          sendMessage,
          setInputValue,
          setOcrError,
        }),
      ),
    ).resolves.toEqual({ reason: "no_text_extracted", submitted: false });
    expect(setOcrError).toHaveBeenLastCalledWith(
      "No text extracted from the selected image.",
    );
    expect(sendMessage).not.toHaveBeenCalled();
    expect(setInputValue).not.toHaveBeenCalled();
    expect(clearSelectedImage).not.toHaveBeenCalled();
  });

  it("blocks duplicate concurrent Enter submissions via submissionLockRef and cleans up silently on cancellation", async () => {
    const submissionLockRef = { current: true };
    const lockedAttempt = await submitShenutePageComposer(
      buildSubmitOptions({ submissionLockRef }),
    );
    expect(lockedAttempt).toEqual({
      reason: "composer_disabled",
      submitted: false,
    });

    const controller = new AbortController();
    controller.abort();
    const image = new File(["fake"], "folio.png", { type: "image/png" });
    const setOcrError = vi.fn();
    const sendMessage = vi.fn();
    const cancelledAttempt = await submitShenutePageComposer(
      buildSubmitOptions({
        abortSignal: controller.signal,
        selectedImage: image,
        sendMessage,
        setOcrError,
      }),
    );

    expect(cancelledAttempt).toEqual({
      reason: "cancelled",
      submitted: false,
    });
    expect(setOcrError).toHaveBeenLastCalledWith(null);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("runs floating composer OCR with a 6000-character limit and fresh page context", async () => {
    const image = new File(["fake"], "folio.png", { type: "image/png" });
    const composeOcrPrompt = vi.fn(async () => ({
      prompt: "Floating OCR prompt",
      success: true as const,
    }));
    const readPageContext = vi.fn(() => handoffPageContext);
    const sendMessage = vi.fn();

    await expect(
      submitFloatingShenuteComposer({
        clearSelectedImage: vi.fn(),
        closeAttachmentMenu: vi.fn(),
        composeOcrPrompt,
        imageContextLabel: "[Image OCR Context]",
        inferenceProvider: "thoth",
        inputValue: "  Explain  ",
        isComposerDisabled: false,
        isShenuteAccessBlocked: false,
        language: "en",
        noTextExtractedMessage: "No text extracted.",
        readPageContext,
        selectedImage: image,
        sendMessage,
        setInputValue: vi.fn(),
        setIsAnswerStylePanelOpen: vi.fn(),
        setOcrError: vi.fn(),
        setOcrPending: vi.fn(),
      }),
    ).resolves.toEqual({
      pageContext: handoffPageContext,
      prompt: "Floating OCR prompt",
      submitted: true,
    });
    expect(composeOcrPrompt).toHaveBeenCalledWith(
      expect.objectContaining({
        basePrompt: "Explain",
        maxOcrCharacters: 6000,
      }),
    );
    expect(readPageContext).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenCalledWith(
      { text: "Floating OCR prompt" },
      { body: { inferenceProvider: "thoth", pageContext: handoffPageContext } },
    );
  });
});
