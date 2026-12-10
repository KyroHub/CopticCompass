import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useCallback, useEffect, useMemo } from "react";

import {
  getMessageText,
  type ChatMessageLike,
} from "@/features/shenute/shared";

import { normalizeChatMessages } from "./shenuteClientUtils";

const SHENUTE_PAGE_CHAT_API_PATH = "/api/shenute";

export function createShenutePageChatTransport() {
  return new DefaultChatTransport({
    api: SHENUTE_PAGE_CHAT_API_PATH,
  });
}

export function getShenutePageRuntimeMessages(
  messages: readonly ChatMessageLike[],
) {
  return normalizeChatMessages(messages);
}

export function shouldSyncShenutePageRuntimeMessages({
  rawMessagesLength,
  runtimeMessagesLength,
}: {
  rawMessagesLength: number;
  runtimeMessagesLength: number;
}) {
  return runtimeMessagesLength !== rawMessagesLength;
}

export function useShenutePageChatRuntime(sessionId?: string) {
  const transport = useMemo(() => createShenutePageChatTransport(), []);
  const {
    messages,
    setMessages,
    sendMessage,
    regenerate,
    stop: stopRawChatResponse,
    status,
    error,
    clearError,
  } = useChat({
    ...(sessionId ? { id: sessionId } : {}),
    transport,
  });
  const typedMessages = useMemo(
    () => getShenutePageRuntimeMessages(messages as ChatMessageLike[]),
    [messages],
  );
  const setHistoryMessages = useCallback(
    (nextMessages: ChatMessageLike[]) => {
      setMessages(nextMessages as UIMessage[]);
    },
    [setMessages],
  );

  const stopChatResponse = useCallback(() => {
    let cancelledAssistantId: string | null = null;
    stopRawChatResponse();
    clearError();

    setMessages((currentMessages) => {
      const last = currentMessages[currentMessages.length - 1];
      if (!last || last.role !== "assistant") {
        return currentMessages;
      }

      const text = getMessageText(last as ChatMessageLike).trim();
      if (text.length === 0) {
        return currentMessages.slice(0, -1);
      }

      cancelledAssistantId = last.id;
      return currentMessages;
    });

    return cancelledAssistantId;
  }, [clearError, setMessages, stopRawChatResponse]);

  useEffect(() => {
    if (
      !shouldSyncShenutePageRuntimeMessages({
        rawMessagesLength: messages.length,
        runtimeMessagesLength: typedMessages.length,
      })
    ) {
      return;
    }

    setMessages(typedMessages as UIMessage[]);
  }, [messages.length, setMessages, typedMessages]);

  return {
    clearError,
    error,
    regenerate,
    sendMessage,
    setHistoryMessages,
    status,
    stopChatResponse,
    typedMessages,
  };
}
