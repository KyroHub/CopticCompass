import "server-only";

import {
  createInitialShenuteServerTurnState,
  isShenuteAbortError,
  reduceShenuteServerTurnState,
} from "@/features/shenute/lib/shenuteTurnMachine";
import { getAuthenticatedUser } from "@/lib/supabase/authQueries";
import { hasSupabaseRuntimeEnv } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

import {
  createShenuteAbortedResponse,
  createShenuteAssistantResponse,
} from "./assistantResponses";
import { createShenuteErrorResponse } from "./chatErrors";
import { extractMessageText } from "./messageAdapters";
import { toPageContext } from "./pageContext";
import { buildShenuteSystemPrompt } from "./prompts";
import {
  toOptionalInferenceProvider,
  toRagInferenceProvider,
} from "./providerSelection";
import { buildShenuteRagContext } from "./ragContext";
import {
  getShenutePayloadSizeResponse,
  getShenuteRateLimitResponse,
} from "./requestGuards";

import type { ShenuteChatRequestPayload } from "./chatTypes";

export async function handleShenuteChatPost(req: Request) {
  try {
    if (req.signal.aborted) {
      return createShenuteAbortedResponse();
    }

    const payloadSizeResponse = getShenutePayloadSizeResponse(req.headers);
    if (payloadSizeResponse) {
      return payloadSizeResponse;
    }

    if (!hasSupabaseRuntimeEnv()) {
      return createShenuteErrorResponse("external_service_unavailable", 503);
    }

    const supabase = await createClient();
    const authenticatedUser = await getAuthenticatedUser(supabase);

    if (!authenticatedUser) {
      return createShenuteErrorResponse("auth_required", 401);
    }

    const rateLimitResponse = await getShenuteRateLimitResponse(
      authenticatedUser.id,
    );
    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    let payload: ShenuteChatRequestPayload;

    try {
      payload = (await req.json()) as ShenuteChatRequestPayload;
    } catch (parseError) {
      if (isShenuteAbortError(parseError, req.signal)) {
        return createShenuteAbortedResponse();
      }
      return createShenuteErrorResponse("validation_failed", 400);
    }

    const { messages } = payload;

    if (!Array.isArray(messages) || messages.length === 0) {
      return createShenuteErrorResponse("validation_failed", 400);
    }

    const queryProvider = toOptionalInferenceProvider(
      new URL(req.url).searchParams.get("provider"),
    );
    const bodyProvider = toOptionalInferenceProvider(payload.inferenceProvider);
    const inferenceProvider = bodyProvider ?? queryProvider ?? "thoth";
    const ragInferenceProvider = toRagInferenceProvider(inferenceProvider);
    const shenuteSessionId =
      typeof payload.id === "string" && payload.id.trim().length > 0
        ? payload.id.trim()
        : "default";
    const pageContext = toPageContext(payload.pageContext);

    let turnState = createInitialShenuteServerTurnState(inferenceProvider);
    const latestMessage = messages[messages.length - 1];
    const latestMessageText = extractMessageText(latestMessage);
    const contextText = await buildShenuteRagContext({
      abortSignal: req.signal,
      inferenceProvider,
      latestMessageText,
      ragInferenceProvider,
    });

    if (req.signal.aborted) {
      turnState = reduceShenuteServerTurnState(turnState, { type: "ABORTED" });
      return createShenuteAbortedResponse();
    }

    turnState = reduceShenuteServerTurnState(turnState, {
      type: "RAG_COMPLETED",
    });

    const systemPrompt = buildShenuteSystemPrompt({
      contextText,
      inferenceProvider,
      pageContext,
    });

    return await createShenuteAssistantResponse({
      abortSignal: req.signal,
      authenticatedUserId: authenticatedUser.id,
      inferenceProvider,
      latestMessageText,
      messages,
      shenuteSessionId,
      systemPrompt,
      turnState,
    });
  } catch (error: unknown) {
    if (isShenuteAbortError(error, req.signal)) {
      return createShenuteAbortedResponse();
    }

    console.error("AI API Error:", error);

    return createShenuteErrorResponse("external_service_unavailable", 500);
  }
}
