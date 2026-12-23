import "server-only";

import { NextResponse } from "next/server";

import {
  isShenuteHistoryPayloadTooLarge,
  normalizeShenuteSavedChatMessages,
  normalizeShenuteSavedChatRows,
  parseShenuteHistoryMessages,
  toOptionalShenuteHistorySessionId,
} from "@/features/shenute/lib/historyPayload";
import {
  deleteChatMessagesByIds,
  deleteChatSessionForUser,
  listChatMessagesForSession,
  listChatMessageSyncRows,
  listChatSessionsForUser,
  upsertChatMessages,
  upsertChatSession,
  type ChatMessageUpsertRow,
} from "@/features/shenute/lib/server/chatHistory";
import { getAuthenticatedUser } from "@/lib/supabase/authQueries";
import { hasSupabaseRuntimeEnv } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

import { consumeShenuteHistoryRateLimit } from "./requestGuards";

type HistoryRequestPayload = {
  sessionId?: unknown;
  messages?: unknown;
};

const HISTORY_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
} as const;

type ShenuteTextPart = {
  text: string;
  type: "text";
};

function getNonRedundantMessageParts(
  content: string,
  parts?: ShenuteTextPart[] | null,
): ShenuteTextPart[] | null {
  if (!Array.isArray(parts) || parts.length === 0) {
    return null;
  }

  if (
    parts.length === 1 &&
    parts[0]?.type === "text" &&
    parts[0].text === content
  ) {
    return null;
  }

  return parts;
}

function areMessagePartsEquivalent(
  left: ShenuteTextPart[] | null,
  right: ShenuteTextPart[] | null,
) {
  if (left === right) {
    return true;
  }

  if (!left || !right || left.length !== right.length) {
    return false;
  }

  return left.every(
    (part, index) =>
      part.type === right[index]?.type && part.text === right[index]?.text,
  );
}

function createHistoryJsonResponse(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders?: Record<string, string>,
) {
  return NextResponse.json(body, {
    headers: {
      ...HISTORY_NO_STORE_HEADERS,
      ...extraHeaders,
    },
    status,
  });
}

function getPayloadTooLargeResponse(headers: Headers) {
  if (!isShenuteHistoryPayloadTooLarge(headers.get("content-length"))) {
    return null;
  }

  return createHistoryJsonResponse(
    { success: false, error: "Shenute history payload is too large." },
    413,
  );
}

async function getHistoryRateLimitFailureResponse(
  userId: string,
  operation: "read" | "write",
) {
  const rateLimit = await consumeShenuteHistoryRateLimit(userId, operation);
  if (rateLimit.ok) {
    return null;
  }

  if (rateLimit.status === 429) {
    return createHistoryJsonResponse(
      {
        error: "Too many history requests. Please wait a moment.",
        success: false,
      },
      429,
      rateLimit.retryAfterSeconds
        ? { "Retry-After": String(rateLimit.retryAfterSeconds) }
        : undefined,
    );
  }

  return createHistoryJsonResponse(
    { success: false, error: "Shenute history is unavailable right now." },
    503,
  );
}

export async function handleShenuteHistoryGet(request: Request) {
  try {
    if (!hasSupabaseRuntimeEnv()) {
      return createHistoryJsonResponse(
        { success: false, error: "Shenute history is unavailable right now." },
        503,
      );
    }

    const url = new URL(request.url);
    const requestedSessionId = toOptionalShenuteHistorySessionId(
      url.searchParams.get("sessionId"),
    );

    const supabase = await createClient();
    const user = await getAuthenticatedUser(supabase);

    if (!user) {
      return createHistoryJsonResponse(
        { success: false, error: "Sign in required." },
        401,
      );
    }

    const rateLimitFailure = await getHistoryRateLimitFailureResponse(
      user.id,
      "read",
    );
    if (rateLimitFailure) {
      return rateLimitFailure;
    }

    const { data: sessions, error: sessionsError } =
      await listChatSessionsForUser(supabase, user.id);

    if (sessionsError) {
      console.error("Failed to fetch Shenute history sessions:", sessionsError);
      return createHistoryJsonResponse(
        { success: false, error: "Could not load history." },
        500,
      );
    }

    let sessionId: string | null = null;
    if (
      requestedSessionId &&
      sessions?.some((session) => session.id === requestedSessionId)
    ) {
      sessionId = requestedSessionId;
    } else if (sessions && sessions.length > 0) {
      sessionId = sessions[0].id;
    }

    if (!sessionId) {
      return createHistoryJsonResponse({
        success: true,
        sessionId: null,
        sessions: sessions ?? [],
        messages: [],
      });
    }

    const { data: messages, error: messagesError } =
      await listChatMessagesForSession(supabase, sessionId);

    if (messagesError) {
      console.error("Failed to fetch Shenute history messages:", messagesError);
      return createHistoryJsonResponse(
        { success: false, error: "Could not load history." },
        500,
      );
    }

    const sanitizedMessages = normalizeShenuteSavedChatRows(messages ?? []);

    return createHistoryJsonResponse({
      success: true,
      sessionId,
      sessions: sessions ?? [],
      messages: sanitizedMessages ?? [],
    });
  } catch (error) {
    console.error("Shenute history GET failed:", error);
    return createHistoryJsonResponse(
      {
        success: false,
        error: "Could not load history.",
      },
      500,
    );
  }
}

export async function handleShenuteHistoryPost(request: Request) {
  try {
    const payloadTooLargeResponse = getPayloadTooLargeResponse(request.headers);
    if (payloadTooLargeResponse) {
      return payloadTooLargeResponse;
    }

    if (!hasSupabaseRuntimeEnv()) {
      return createHistoryJsonResponse(
        { success: false, error: "Shenute history is unavailable right now." },
        503,
      );
    }

    const supabase = await createClient();
    const user = await getAuthenticatedUser(supabase);

    if (!user) {
      return createHistoryJsonResponse(
        { success: false, error: "Sign in required." },
        401,
      );
    }

    const rateLimitFailure = await getHistoryRateLimitFailureResponse(
      user.id,
      "write",
    );
    if (rateLimitFailure) {
      return rateLimitFailure;
    }

    const body = (await request.json()) as HistoryRequestPayload;
    const sessionId =
      toOptionalShenuteHistorySessionId(body.sessionId) ?? crypto.randomUUID();
    const messages = normalizeShenuteSavedChatMessages(
      parseShenuteHistoryMessages(body.messages),
    );

    if (messages.length === 0) {
      return createHistoryJsonResponse(
        { success: false, error: "No valid messages to save." },
        400,
      );
    }

    const now = new Date().toISOString();
    const { error: sessionError } = await upsertChatSession(supabase, {
      id: sessionId,
      user_id: user.id,
      title: "Shenute AI conversation",
      metadata: { source: "shenute" },
      updated_at: now,
    });

    if (sessionError) {
      console.error(
        "Failed to create or update Shenute session:",
        sessionError,
      );
      return createHistoryJsonResponse(
        { success: false, error: "Could not save history." },
        500,
      );
    }

    const { data: existingMessages, error: fetchError } =
      await listChatMessageSyncRows(supabase, sessionId);

    if (fetchError) {
      console.error("Failed to fetch existing messages for sync:", fetchError);
    }

    const existingByClientId = new Map(
      (existingMessages ?? [])
        .filter(
          (
            row,
          ): row is typeof row & {
            client_message_id: string;
          } => typeof row.client_message_id === "string",
        )
        .map((row) => [row.client_message_id, row]),
    );

    const maxExistingCreatedAtMs = (existingMessages ?? []).reduce(
      (maxMs, row) => {
        const parsedMs = row.created_at ? Date.parse(row.created_at) : 0;
        return Number.isFinite(parsedMs) ? Math.max(maxMs, parsedMs) : maxMs;
      },
      0,
    );
    let nextTimestampMs = Math.max(Date.parse(now), maxExistingCreatedAtMs + 1);

    const rowsToUpsert: ChatMessageUpsertRow[] = [];

    for (const message of messages) {
      const existing = existingByClientId.get(message.id);
      const nonRedundantParts = getNonRedundantMessageParts(
        message.content,
        message.parts,
      );

      if (
        existing &&
        existing.role === message.role &&
        existing.content === message.content &&
        areMessagePartsEquivalent(
          getNonRedundantMessageParts(
            existing.content,
            existing.metadata?.parts,
          ),
          nonRedundantParts,
        )
      ) {
        continue;
      }

      let createdAt = existing?.created_at ?? null;
      if (!createdAt) {
        createdAt = new Date(nextTimestampMs).toISOString();
        nextTimestampMs += 1;
      }

      rowsToUpsert.push({
        id: existing?.id ?? crypto.randomUUID(),
        session_id: sessionId,
        client_message_id: message.id,
        role: message.role,
        content: message.content,
        metadata: nonRedundantParts ? { parts: nonRedundantParts } : {},
        created_at: createdAt,
      });
    }

    if (rowsToUpsert.length > 0) {
      const { error: messagesError } = await upsertChatMessages(
        supabase,
        rowsToUpsert,
      );

      if (messagesError) {
        console.error("Failed to upsert Shenute messages:", messagesError);
        return createHistoryJsonResponse(
          { success: false, error: "Could not save history." },
          500,
        );
      }
    }

    const activeClientIds = new Set(messages.map((message) => message.id));
    const staleRowIds = (existingMessages ?? [])
      .filter(
        (row) =>
          !row.client_message_id || !activeClientIds.has(row.client_message_id),
      )
      .map((row) => row.id);

    if (staleRowIds.length > 0) {
      const { error: pruneError } = await deleteChatMessagesByIds(supabase, {
        messageIds: staleRowIds,
        sessionId,
      });
      if (pruneError) {
        console.error("Failed to prune removed Shenute messages:", pruneError);
      }
    }

    const { data: refreshedSessions, error: refreshedSessionsError } =
      await listChatSessionsForUser(supabase, user.id);

    if (refreshedSessionsError) {
      console.error(
        "Failed to refresh Shenute history sessions:",
        refreshedSessionsError,
      );
    }

    return createHistoryJsonResponse({
      success: true,
      sessionId,
      sessions: refreshedSessions ?? [],
    });
  } catch (error) {
    console.error("Shenute history POST failed:", error);
    return createHistoryJsonResponse(
      {
        success: false,
        error: "Could not save history.",
      },
      500,
    );
  }
}

export async function handleShenuteHistoryDelete(request: Request) {
  try {
    if (!hasSupabaseRuntimeEnv()) {
      return createHistoryJsonResponse(
        { success: false, error: "Shenute history is unavailable right now." },
        503,
      );
    }

    const url = new URL(request.url);
    const sessionId = toOptionalShenuteHistorySessionId(
      url.searchParams.get("sessionId"),
    );

    if (!sessionId) {
      return createHistoryJsonResponse(
        { success: false, error: "A valid session id is required." },
        400,
      );
    }

    const supabase = await createClient();
    const user = await getAuthenticatedUser(supabase);

    if (!user) {
      return createHistoryJsonResponse(
        { success: false, error: "Sign in required." },
        401,
      );
    }

    const rateLimitFailure = await getHistoryRateLimitFailureResponse(
      user.id,
      "write",
    );
    if (rateLimitFailure) {
      return rateLimitFailure;
    }

    const { error } = await deleteChatSessionForUser(supabase, {
      sessionId,
      userId: user.id,
    });

    if (error) {
      console.error("Failed to delete Shenute history session:", error);
      return createHistoryJsonResponse(
        { success: false, error: "Could not clear conversation." },
        500,
      );
    }

    return createHistoryJsonResponse({ success: true, sessionId });
  } catch (error) {
    console.error("Shenute history DELETE failed:", error);
    return createHistoryJsonResponse(
      {
        success: false,
        error: "Could not clear conversation.",
      },
      500,
    );
  }
}
