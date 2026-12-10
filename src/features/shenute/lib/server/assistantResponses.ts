import "server-only";

import { streamText, type UIMessage } from "ai";

import {
  createHfAssistantText,
  createOpenRouterAssistantText,
  createThothAssistantText,
} from "@/features/shenute/lib/server/chatCompletions";
import {
  getConfiguredHuggingFaceFallbacks,
  isShenuteAbortError,
  reduceShenuteServerTurnState,
  type ShenuteServerTurnState,
} from "@/features/shenute/lib/shenuteTurnMachine";
import { getGeminiModel } from "@/lib/gemini";

import {
  createShenuteErrorResponse,
  getShenuteProviderErrorMessage,
  isRateLimitError,
} from "./chatErrors";
import {
  buildThothQuery,
  toGeminiMessages,
  toOpenAiMessages,
  toOpenRouterMessages,
} from "./messageAdapters";
import { cacheReasoningDetails } from "./openRouterReasoningCache";
import {
  hasGeminiConfigured,
  hasOpenRouterConfigured,
} from "./providerSelection";
import { createStaticAssistantStream } from "./staticAssistantStream";

import type { InferenceProvider } from "./chatTypes";

type ShenuteAssistantResponseOptions = {
  abortSignal?: AbortSignal;
  authenticatedUserId: string;
  inferenceProvider: InferenceProvider;
  latestMessageText: string;
  messages: UIMessage[];
  shenuteSessionId: string;
  systemPrompt: string;
  turnState?: ShenuteServerTurnState;
};

export function createShenuteAbortedResponse() {
  return new Response(null, { status: 499 });
}

/**
 * Calls OpenRouter in non-streaming mode so reasoning details can be cached
 * before the text is wrapped back into an AI SDK-compatible stream.
 */
async function createOpenRouterAssistantResponse(
  options: Pick<
    ShenuteAssistantResponseOptions,
    | "abortSignal"
    | "authenticatedUserId"
    | "latestMessageText"
    | "messages"
    | "shenuteSessionId"
    | "systemPrompt"
  >,
) {
  const { reasoningDetails, responseText } =
    await createOpenRouterAssistantText(
      [
        { role: "system" as const, content: options.systemPrompt },
        ...toOpenRouterMessages(
          options.messages,
          options.shenuteSessionId,
          options.authenticatedUserId,
        ),
        ...(options.latestMessageText
          ? []
          : [
              {
                role: "user" as const,
                content: "Please answer the latest user request.",
              },
            ]),
      ],
      {
        enableReasoning: true,
        fallbackText:
          "I could not generate a response from OpenRouter right now.",
        signal: options.abortSignal,
      },
    );

  if (options.abortSignal?.aborted) {
    return createShenuteAbortedResponse();
  }

  if (typeof reasoningDetails !== "undefined") {
    cacheReasoningDetails(
      options.authenticatedUserId,
      options.shenuteSessionId,
      responseText,
      reasoningDetails,
    );
  }

  return createStaticAssistantStream(responseText);
}

/**
 * Uses Gemini's native streaming path and maps provider failures through the
 * shared Shenute public-error copy.
 */
function createGeminiStreamResponse(
  options: Pick<
    ShenuteAssistantResponseOptions,
    "abortSignal" | "messages" | "systemPrompt"
  >,
  logPrefix = "Gemini streaming failed:",
) {
  const result = streamText({
    abortSignal: options.abortSignal,
    model: getGeminiModel(),
    system: options.systemPrompt,
    messages: toGeminiMessages(options.messages),
  });

  return result.toUIMessageStreamResponse({
    onError: (error) => {
      if (isShenuteAbortError(error, options.abortSignal)) {
        return "";
      }
      return getShenuteProviderErrorMessage(error, logPrefix);
    },
  });
}

/**
 * Handles the Hugging Face provider path and transitions through configured
 * Gemini or OpenRouter fallbacks via `reduceShenuteServerTurnState` when HF
 * returns a rate-limit failure.
 */
async function createHuggingFaceResponseWithFallback(
  options: ShenuteAssistantResponseOptions,
  initialState: ShenuteServerTurnState,
) {
  let state = initialState;

  try {
    const { responseText } = await createHfAssistantText(
      [
        { role: "system" as const, content: options.systemPrompt },
        ...toOpenAiMessages(options.messages),
        ...(options.latestMessageText
          ? []
          : [
              {
                role: "user" as const,
                content: "Please answer the latest user request.",
              },
            ]),
      ],
      {
        fallbackText:
          "I could not generate a response from Hugging Face right now.",
        signal: options.abortSignal,
      },
    );

    if (options.abortSignal?.aborted) {
      return createShenuteAbortedResponse();
    }

    reduceShenuteServerTurnState(state, { type: "PRIMARY_STREAM_READY" });
    return createStaticAssistantStream(responseText);
  } catch (hfError) {
    if (isShenuteAbortError(hfError, options.abortSignal)) {
      reduceShenuteServerTurnState(state, { type: "ABORTED" });
      return createShenuteAbortedResponse();
    }

    const availableFallbacks = getConfiguredHuggingFaceFallbacks({
      hasGemini: hasGeminiConfigured(),
      hasOpenRouter: hasOpenRouterConfigured(),
    });
    const rateLimited = isRateLimitError(hfError);
    state = reduceShenuteServerTurnState(state, {
      availableFallbacks,
      isRateLimited: rateLimited,
      type: "PRIMARY_FAILED",
    });

    if (!rateLimited) {
      throw hfError;
    }

    console.warn("HF rate-limited, attempting provider fallback.", hfError);

    while (state.phase === "invoking_fallback") {
      if (options.abortSignal?.aborted) {
        return createShenuteAbortedResponse();
      }

      const activeFallback = state.fallbackProvider;
      try {
        const response =
          activeFallback === "gemini"
            ? createGeminiStreamResponse(
                options,
                "Gemini fallback streaming failed:",
              )
            : await createOpenRouterAssistantResponse(options);
        state = reduceShenuteServerTurnState(state, {
          type: "FALLBACK_STREAM_READY",
        });
        return response;
      } catch (fallbackError) {
        if (isShenuteAbortError(fallbackError, options.abortSignal)) {
          return createShenuteAbortedResponse();
        }
        console.error(
          `${activeFallback} fallback failed after HF 429:`,
          fallbackError,
        );
        state = reduceShenuteServerTurnState(state, {
          availableFallbacks,
          type: "FALLBACK_FAILED",
        });
      }
    }

    return createShenuteErrorResponse("rate_limited", 429);
  }
}

/**
 * Routes a Shenute request to the selected provider while normalizing every
 * provider's output into a UI message stream response.
 */
export async function createShenuteAssistantResponse(
  options: ShenuteAssistantResponseOptions,
) {
  if (options.abortSignal?.aborted) {
    return createShenuteAbortedResponse();
  }

  const invokingState: ShenuteServerTurnState =
    options.turnState && options.turnState.phase === "invoking_primary"
      ? options.turnState
      : { phase: "invoking_primary", provider: options.inferenceProvider };

  try {
    if (
      options.inferenceProvider === "gemini" ||
      options.inferenceProvider === "gemini_nmt"
    ) {
      return createGeminiStreamResponse(options);
    }

    if (options.inferenceProvider === "openrouter") {
      return await createOpenRouterAssistantResponse(options);
    }

    if (options.inferenceProvider === "thoth") {
      const { responseText } = await createThothAssistantText({
        fallbackText:
          "I could not generate a response from Shenute AI Expert right now.",
        query: buildThothQuery(options.systemPrompt, options.messages),
        signal: options.abortSignal,
        user: options.authenticatedUserId,
      });

      if (options.abortSignal?.aborted) {
        return createShenuteAbortedResponse();
      }

      return createStaticAssistantStream(responseText);
    }

    return await createHuggingFaceResponseWithFallback(options, invokingState);
  } catch (error) {
    if (isShenuteAbortError(error, options.abortSignal)) {
      return createShenuteAbortedResponse();
    }
    throw error;
  }
}
