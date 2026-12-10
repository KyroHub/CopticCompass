import { useCallback, useMemo, useRef, useState } from "react";

import type { ShenuteHandoffPageContext } from "@/features/shenute/handoff";
import {
  submitShenuteFeedbackOnline,
  type FeedbackResponsePayload,
  type SubmitShenuteFeedbackOptions,
} from "@/features/shenute/lib/client/shenuteClientApi";
import {
  createInitialShenuteFeedbackMachineState,
  isShenuteMessageFeedbackPending,
  reduceShenuteFeedbackMachineState,
  type ShenuteFeedbackMachineEvent,
  type ShenuteFeedbackMachineState,
} from "@/features/shenute/lib/shenuteFeedbackMachine";
import {
  getMessageText,
  type ChatMessageLike,
  type ShenuteFeedbackSignal,
  type ShenuteProvider,
  type ShenuteReactionSignal,
} from "@/features/shenute/shared";
import { getPublicErrorMessage, isAppErrorCode } from "@/lib/errors";
import type { Language } from "@/types/i18n";

export type ShenuteFeedbackState = {
  message: string;
  status: "error" | "pending" | "success";
};

export type ShenuteFeedbackStateByMessage = Record<
  string,
  ShenuteFeedbackState
>;

export type ShenuteFeedbackSubmissionCopy = {
  promptMissing: string;
  saveFailed: string;
  saved: string;
  savedLearningDelayed: string;
  savedWithRag: string;
  saving: string;
  signIn: string;
  writeAdminFeedback: string;
};

type SubmitFeedbackSignalOptions = {
  assistantMessage: ChatMessageLike;
  feedbackText?: string;
  promptMessage: ChatMessageLike | null;
  signal: ShenuteFeedbackSignal;
};

type UseShenuteFeedbackSubmissionOptions = {
  copy: ShenuteFeedbackSubmissionCopy;
  getShenuteSessionId: () => string;
  inferenceProvider: ShenuteProvider;
  isAuthenticated: boolean;
  language: Language;
  pageContext?: ShenuteHandoffPageContext | null;
  submitFeedback?: (
    options: SubmitShenuteFeedbackOptions,
  ) => ReturnType<typeof submitShenuteFeedbackOnline>;
};

export function getShenuteFeedbackFailureMessage(
  payload: FeedbackResponsePayload,
  fallback: string,
  language: Language,
) {
  return isAppErrorCode(payload.code)
    ? getPublicErrorMessage(payload.code, language, "feedback")
    : fallback;
}

export function getShenuteFeedbackSuccessMessage(
  payload: FeedbackResponsePayload,
  copy: Pick<
    ShenuteFeedbackSubmissionCopy,
    "saved" | "savedLearningDelayed" | "savedWithRag"
  >,
) {
  if (payload.ragIngested) {
    return copy.savedWithRag;
  }

  if (payload.ragWarning) {
    return copy.savedLearningDelayed;
  }

  return copy.saved;
}

export function useShenuteFeedbackSubmission({
  copy,
  getShenuteSessionId,
  inferenceProvider,
  isAuthenticated,
  language,
  pageContext,
  submitFeedback = submitShenuteFeedbackOnline,
}: UseShenuteFeedbackSubmissionOptions) {
  const {
    promptMissing,
    saveFailed,
    saved,
    savedLearningDelayed,
    savedWithRag,
    saving,
    signIn,
    writeAdminFeedback,
  } = copy;
  const [machineState, setMachineState] = useState<ShenuteFeedbackMachineState>(
    createInitialShenuteFeedbackMachineState,
  );
  const latestStateRef = useRef<ShenuteFeedbackMachineState>(machineState);

  const dispatch = useCallback((event: ShenuteFeedbackMachineEvent) => {
    const nextState = reduceShenuteFeedbackMachineState(
      latestStateRef.current,
      event,
    );
    latestStateRef.current = nextState;
    setMachineState(nextState);
    return nextState;
  }, []);

  const setAdminFeedbackDraft = useCallback(
    (messageId: string, value: string) => {
      dispatch({
        draft: value,
        messageId,
        type: "ADMIN_DRAFT_UPDATED",
      });
    },
    [dispatch],
  );

  const submitFeedbackSignal = useCallback(
    async (options: SubmitFeedbackSignalOptions) => {
      const messageId = options.assistantMessage.id;
      if (isShenuteMessageFeedbackPending(latestStateRef.current, messageId)) {
        return false;
      }

      if (!isAuthenticated) {
        dispatch({
          errorMessage: signIn,
          messageId,
          type: "VALIDATION_FAILED",
        });
        return false;
      }

      const assistantResponse = getMessageText(options.assistantMessage);
      const prompt = options.promptMessage
        ? getMessageText(options.promptMessage)
        : "";

      if (!assistantResponse || !prompt) {
        dispatch({
          errorMessage: promptMissing,
          messageId,
          type: "VALIDATION_FAILED",
        });
        return false;
      }

      dispatch({
        messageId,
        pendingMessage: saving,
        type: "SUBMIT_STARTED",
      });

      try {
        const { ok, payload } = await submitFeedback({
          assistantMessageId: messageId,
          assistantResponse,
          feedbackText: options.feedbackText,
          inferenceProvider,
          pageContext: pageContext ?? undefined,
          prompt,
          shenuteSessionId: getShenuteSessionId(),
          signal: options.signal,
          userMessageId: options.promptMessage?.id,
        });

        if (!ok || !payload.success) {
          dispatch({
            errorMessage: getShenuteFeedbackFailureMessage(
              payload,
              saveFailed,
              language,
            ),
            messageId,
            type: "SUBMIT_FAILED",
          });
          return false;
        }

        dispatch({
          messageId,
          ragIngested: payload.ragIngested === true,
          ragWarning: payload.ragWarning === true,
          signal: options.signal,
          successMessage: getShenuteFeedbackSuccessMessage(payload, {
            saved,
            savedLearningDelayed,
            savedWithRag,
          }),
          type: "SUBMIT_SUCCEEDED",
        });

        return true;
      } catch {
        dispatch({
          errorMessage: saveFailed,
          messageId,
          type: "SUBMIT_FAILED",
        });
        return false;
      }
    },
    [
      dispatch,
      getShenuteSessionId,
      inferenceProvider,
      isAuthenticated,
      language,
      pageContext,
      promptMissing,
      saveFailed,
      saved,
      savedLearningDelayed,
      savedWithRag,
      saving,
      signIn,
      submitFeedback,
    ],
  );

  const handleReaction = useCallback(
    async (
      signal: ShenuteReactionSignal,
      assistantMessage: ChatMessageLike,
      promptMessage: ChatMessageLike | null,
    ) => {
      await submitFeedbackSignal({
        assistantMessage,
        promptMessage,
        signal,
      });
    },
    [submitFeedbackSignal],
  );

  const handleAdminFeedbackSubmit = useCallback(
    async (
      assistantMessage: ChatMessageLike,
      promptMessage: ChatMessageLike | null,
    ) => {
      const messageId = assistantMessage.id;
      if (isShenuteMessageFeedbackPending(latestStateRef.current, messageId)) {
        return;
      }

      const draft =
        latestStateRef.current.byMessageId[messageId]?.adminDraft.trim() ?? "";
      if (!draft) {
        dispatch({
          errorMessage: writeAdminFeedback,
          messageId,
          type: "VALIDATION_FAILED",
        });
        return;
      }

      await submitFeedbackSignal({
        assistantMessage,
        feedbackText: draft,
        promptMessage,
        signal: "admin_feedback",
      });
    },
    [dispatch, submitFeedbackSignal, writeAdminFeedback],
  );

  const resetFeedbackSubmissionState = useCallback(() => {
    dispatch({ type: "RESET_ALL" });
  }, [dispatch]);

  const {
    adminFeedbackDraftByMessage,
    feedbackStateByMessage,
    selectedReactionByMessage,
  } = useMemo(() => {
    const reactions: Record<string, ShenuteReactionSignal> = {};
    const drafts: Record<string, string> = {};
    const states: ShenuteFeedbackStateByMessage = {};

    for (const [messageId, entry] of Object.entries(machineState.byMessageId)) {
      if (entry.committedReaction) {
        reactions[messageId] = entry.committedReaction;
      }
      if (entry.adminDraft.length > 0) {
        drafts[messageId] = entry.adminDraft;
      }
      if (entry.request) {
        states[messageId] = entry.request;
      }
    }

    return {
      adminFeedbackDraftByMessage: drafts,
      feedbackStateByMessage: states,
      selectedReactionByMessage: reactions,
    };
  }, [machineState.byMessageId]);

  return {
    adminFeedbackDraftByMessage,
    feedbackStateByMessage,
    handleAdminFeedbackSubmit,
    handleReaction,
    resetFeedbackSubmissionState,
    selectedReactionByMessage,
    setAdminFeedbackDraft,
  };
}
