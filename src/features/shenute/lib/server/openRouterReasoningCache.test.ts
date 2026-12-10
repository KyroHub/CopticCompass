import { beforeEach, describe, expect, it } from "vitest";

import {
  cacheReasoningDetails,
  getCachedReasoningDetails,
  getOpenRouterReasoningCacheKey,
} from "./openRouterReasoningCache";

type GlobalWithStore = typeof globalThis & {
  __copticOpenRouterReasoningStore?: Map<string, unknown>;
};

describe("openRouterReasoningCache", () => {
  beforeEach(() => {
    (globalThis as GlobalWithStore).__copticOpenRouterReasoningStore?.clear();
  });

  it("namespaces cached reasoning details by userId and sessionId", () => {
    expect(getOpenRouterReasoningCacheKey("user-a", "session-1")).toBe(
      "user-a:session-1",
    );

    cacheReasoningDetails("user-a", "session-1", "Answer text", {
      steps: ["a"],
    });

    expect(
      getCachedReasoningDetails("user-a", "session-1", "Answer text"),
    ).toEqual({ steps: ["a"] });
    expect(
      getCachedReasoningDetails("user-b", "session-1", "Answer text"),
    ).toBeUndefined();
  });

  it("bounds total cached sessions so the global store cannot grow unbounded", () => {
    for (let index = 0; index < 510; index += 1) {
      cacheReasoningDetails(`user-${index}`, "session", "Answer", { index });
    }

    const store = (globalThis as GlobalWithStore)
      .__copticOpenRouterReasoningStore;
    expect(store?.size).toBeLessThanOrEqual(500);
  });
});
