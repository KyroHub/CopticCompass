type OpenRouterReasoningCacheEntry = {
  byAssistantContent: Map<string, unknown>;
  updatedAt: number;
};

type GlobalWithOpenRouterReasoningStore = typeof globalThis & {
  __copticOpenRouterReasoningStore?: Map<string, OpenRouterReasoningCacheEntry>;
};

const OPENROUTER_REASONING_TTL_MS = 4 * 60 * 60 * 1000;
const MAX_OPENROUTER_REASONING_SESSIONS = 500;
const MAX_REASONING_MESSAGES_PER_SESSION = 50;

function getOpenRouterReasoningStore() {
  const globalWithStore = globalThis as GlobalWithOpenRouterReasoningStore;
  if (!globalWithStore.__copticOpenRouterReasoningStore) {
    globalWithStore.__copticOpenRouterReasoningStore = new Map();
  }

  return globalWithStore.__copticOpenRouterReasoningStore;
}

export function getOpenRouterReasoningCacheKey(
  authenticatedUserId: string,
  shenuteSessionId: string,
) {
  return `${authenticatedUserId}:${shenuteSessionId}`;
}

function pruneOpenRouterReasoningStore(
  store: Map<string, OpenRouterReasoningCacheEntry>,
) {
  const now = Date.now();

  for (const [cacheKey, entry] of store.entries()) {
    if (now - entry.updatedAt > OPENROUTER_REASONING_TTL_MS) {
      store.delete(cacheKey);
    }
  }

  while (store.size > MAX_OPENROUTER_REASONING_SESSIONS) {
    let oldestKey: string | null = null;
    let oldestUpdatedAt = Number.POSITIVE_INFINITY;

    for (const [cacheKey, entry] of store.entries()) {
      if (entry.updatedAt < oldestUpdatedAt) {
        oldestUpdatedAt = entry.updatedAt;
        oldestKey = cacheKey;
      }
    }

    if (!oldestKey) {
      break;
    }
    store.delete(oldestKey);
  }
}

export function getCachedReasoningDetails(
  authenticatedUserId: string,
  shenuteSessionId: string,
  assistantContent: string,
) {
  if (!authenticatedUserId || !shenuteSessionId || !assistantContent) {
    return undefined;
  }

  const store = getOpenRouterReasoningStore();
  pruneOpenRouterReasoningStore(store);
  const cacheKey = getOpenRouterReasoningCacheKey(
    authenticatedUserId,
    shenuteSessionId,
  );
  const entry = store.get(cacheKey);
  if (!entry) {
    return undefined;
  }

  entry.updatedAt = Date.now();
  return entry.byAssistantContent.get(assistantContent);
}

export function cacheReasoningDetails(
  authenticatedUserId: string,
  shenuteSessionId: string,
  assistantContent: string,
  reasoningDetails: unknown,
) {
  if (
    !authenticatedUserId ||
    !shenuteSessionId ||
    !assistantContent ||
    typeof reasoningDetails === "undefined"
  ) {
    return;
  }

  const store = getOpenRouterReasoningStore();
  const cacheKey = getOpenRouterReasoningCacheKey(
    authenticatedUserId,
    shenuteSessionId,
  );
  const entry =
    store.get(cacheKey) ??
    ({
      byAssistantContent: new Map<string, unknown>(),
      updatedAt: Date.now(),
    } satisfies OpenRouterReasoningCacheEntry);

  if (entry.byAssistantContent.has(assistantContent)) {
    entry.byAssistantContent.delete(assistantContent);
  }
  entry.byAssistantContent.set(assistantContent, reasoningDetails);
  while (entry.byAssistantContent.size > MAX_REASONING_MESSAGES_PER_SESSION) {
    const oldestContentKey = entry.byAssistantContent.keys().next().value;
    if (typeof oldestContentKey !== "string") {
      break;
    }
    entry.byAssistantContent.delete(oldestContentKey);
  }

  entry.updatedAt = Date.now();
  store.set(cacheKey, entry);
  pruneOpenRouterReasoningStore(store);
}
