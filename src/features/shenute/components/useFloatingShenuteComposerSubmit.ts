import { useCallback, useEffect, useRef, type FormEvent } from "react";

import { processOCRImage } from "@/actions/ocrActions";
import type { ShenuteProvider } from "@/features/shenute/shared";
import type { Language } from "@/types/i18n";

import {
  composeShenuteOcrPrompt,
  type ComposeShenuteOcrPromptOptions,
  type ProcessShenuteOcrImage,
} from "./shenuteOcrPrompt";

import type { FloatingShenutePageContext } from "./floatingShenuteContext";

const FLOATING_SHENUTE_OCR_CHARACTER_LIMIT = 6000;

type FloatingShenuteSendMessage = (
  message: { text: string },
  options: {
    body: {
      inferenceProvider: ShenuteProvider;
      pageContext: FloatingShenutePageContext;
    };
  },
) => unknown;

type ComposeFloatingShenuteOcrPrompt = (
  options: ComposeShenuteOcrPromptOptions,
) => ReturnType<typeof composeShenuteOcrPrompt>;

export type SubmitFloatingShenuteComposerOptions = {
  abortSignal?: AbortSignal;
  clearSelectedImage: () => void;
  closeAttachmentMenu: () => void;
  composeOcrPrompt?: ComposeFloatingShenuteOcrPrompt;
  imageContextLabel: string;
  inferenceProvider: ShenuteProvider;
  inputValue: string;
  isComposerDisabled: boolean;
  isShenuteAccessBlocked: boolean;
  language: Language;
  noTextExtractedMessage: string;
  processImage?: ProcessShenuteOcrImage;
  readPageContext: () => FloatingShenutePageContext;
  selectedImage: File | null;
  sendMessage: FloatingShenuteSendMessage;
  setInputValue: (value: string) => void;
  setIsAnswerStylePanelOpen: (value: boolean) => void;
  setOcrError: (value: string | null) => void;
  setOcrPending: (value: boolean) => void;
  submissionLockRef?: { current: boolean };
};

type SubmitFloatingShenuteComposerResult =
  | {
      reason:
        | "access_blocked"
        | "cancelled"
        | "composer_disabled"
        | "empty_prompt"
        | "no_text_extracted"
        | "ocr_failed";
      submitted: false;
    }
  | {
      pageContext: FloatingShenutePageContext;
      prompt: string;
      submitted: true;
    };

export async function submitFloatingShenuteComposer({
  abortSignal,
  clearSelectedImage,
  closeAttachmentMenu,
  composeOcrPrompt = composeShenuteOcrPrompt,
  imageContextLabel,
  inferenceProvider,
  inputValue,
  isComposerDisabled,
  isShenuteAccessBlocked,
  language,
  noTextExtractedMessage,
  processImage = processOCRImage,
  readPageContext,
  selectedImage,
  sendMessage,
  setInputValue,
  setIsAnswerStylePanelOpen,
  setOcrError,
  setOcrPending,
  submissionLockRef,
}: SubmitFloatingShenuteComposerOptions): Promise<SubmitFloatingShenuteComposerResult> {
  if (isShenuteAccessBlocked) {
    return { reason: "access_blocked", submitted: false };
  }

  const trimmed = inputValue.trim();
  if (!trimmed && !selectedImage) {
    return { reason: "empty_prompt", submitted: false };
  }

  if (isComposerDisabled || submissionLockRef?.current) {
    return { reason: "composer_disabled", submitted: false };
  }

  if (submissionLockRef) {
    submissionLockRef.current = true;
  }

  try {
    let composedPrompt = trimmed;

    if (selectedImage) {
      setOcrPending(true);
      setOcrError(null);

      try {
        const ocrPrompt = await composeOcrPrompt({
          ...(abortSignal ? { abortSignal } : {}),
          basePrompt: composedPrompt,
          image: selectedImage,
          imageContextLabel,
          language,
          maxOcrCharacters: FLOATING_SHENUTE_OCR_CHARACTER_LIMIT,
          processImage,
        });

        if (!ocrPrompt.success) {
          if ("cancelled" in ocrPrompt && ocrPrompt.cancelled) {
            setOcrError(null);
            return { reason: "cancelled", submitted: false };
          }

          setOcrError(ocrPrompt.error);
          return { reason: "ocr_failed", submitted: false };
        }

        composedPrompt = ocrPrompt.prompt;
      } finally {
        setOcrPending(false);
      }
    }

    if (abortSignal?.aborted) {
      setOcrError(null);
      return { reason: "cancelled", submitted: false };
    }

    if (!composedPrompt.trim()) {
      setOcrError(noTextExtractedMessage);
      return { reason: "no_text_extracted", submitted: false };
    }

    const pageContext = readPageContext();

    sendMessage(
      { text: composedPrompt },
      {
        body: {
          inferenceProvider,
          pageContext,
        },
      },
    );
    setInputValue("");
    setIsAnswerStylePanelOpen(false);
    closeAttachmentMenu();
    clearSelectedImage();

    return {
      pageContext,
      prompt: composedPrompt,
      submitted: true,
    };
  } finally {
    if (submissionLockRef) {
      submissionLockRef.current = false;
    }
  }
}

export function useFloatingShenuteComposerSubmit({
  clearSelectedImage,
  closeAttachmentMenu,
  imageContextLabel,
  inferenceProvider,
  inputValue,
  isComposerDisabled,
  isShenuteAccessBlocked,
  language,
  noTextExtractedMessage,
  readPageContext,
  selectedImage,
  sendMessage,
  setInputValue,
  setIsAnswerStylePanelOpen,
  setOcrError,
  setOcrPending,
}: Omit<
  SubmitFloatingShenuteComposerOptions,
  "abortSignal" | "composeOcrPrompt" | "processImage" | "submissionLockRef"
>) {
  const submissionLockRef = useRef(false);
  const activeAbortRef = useRef<AbortController | null>(null);

  const cancelPendingOcrSubmission = useCallback(() => {
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
      activeAbortRef.current = null;
    };
  }, []);

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();

      if (submissionLockRef.current) {
        return;
      }

      const controller = new AbortController();
      activeAbortRef.current = controller;

      try {
        await submitFloatingShenuteComposer({
          abortSignal: controller.signal,
          clearSelectedImage,
          closeAttachmentMenu,
          imageContextLabel,
          inferenceProvider,
          inputValue,
          isComposerDisabled,
          isShenuteAccessBlocked,
          language,
          noTextExtractedMessage,
          readPageContext,
          selectedImage,
          sendMessage,
          setInputValue,
          setIsAnswerStylePanelOpen,
          setOcrError,
          setOcrPending,
          submissionLockRef,
        });
      } finally {
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
      }
    },
    [
      clearSelectedImage,
      closeAttachmentMenu,
      imageContextLabel,
      inferenceProvider,
      inputValue,
      isComposerDisabled,
      isShenuteAccessBlocked,
      language,
      noTextExtractedMessage,
      readPageContext,
      selectedImage,
      sendMessage,
      setInputValue,
      setIsAnswerStylePanelOpen,
      setOcrError,
      setOcrPending,
    ],
  );

  return {
    cancelPendingOcrSubmission,
    handleSubmit,
  };
}
