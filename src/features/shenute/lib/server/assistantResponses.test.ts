import { beforeEach, describe, expect, it, vi } from "vitest";

describe("createShenuteAssistantResponse fallback & abort resilience", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("catches async OpenRouter fallback rejections after HF 429 and returns 429 instead of leaking 500", async () => {
    vi.doMock("@/features/shenute/lib/server/chatCompletions", () => ({
      createHfAssistantText: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error("429 rate limit"), { status: 429 }),
        ),
      createOpenRouterAssistantText: vi
        .fn()
        .mockRejectedValue(new Error("OpenRouter upstream outage")),
      createThothAssistantText: vi.fn(),
    }));
    vi.doMock("@/lib/gemini", () => ({
      getGeminiModel: vi.fn(),
    }));
    vi.doMock("./providerSelection", () => ({
      hasGeminiConfigured: () => false,
      hasOpenRouterConfigured: () => true,
    }));

    const { createShenuteAssistantResponse } =
      await import("./assistantResponses");

    const response = await createShenuteAssistantResponse({
      authenticatedUserId: "user-1",
      inferenceProvider: "hf",
      latestMessageText: "Explain ⳳⲉⲛ",
      messages: [],
      shenuteSessionId: "session-1",
      systemPrompt: "System prompt",
    });

    expect(response.status).toBe(429);
  });

  it("returns clean 499 aborted response when client AbortController cancels stream", async () => {
    const controller = new AbortController();
    controller.abort();

    const createThothAssistantText = vi.fn();
    vi.doMock("@/features/shenute/lib/server/chatCompletions", () => ({
      createHfAssistantText: vi.fn(),
      createOpenRouterAssistantText: vi.fn(),
      createThothAssistantText,
    }));
    vi.doMock("@/lib/gemini", () => ({
      getGeminiModel: vi.fn(),
    }));

    const { createShenuteAssistantResponse } =
      await import("./assistantResponses");

    const response = await createShenuteAssistantResponse({
      abortSignal: controller.signal,
      authenticatedUserId: "user-1",
      inferenceProvider: "thoth",
      latestMessageText: "Translate",
      messages: [],
      shenuteSessionId: "session-1",
      systemPrompt: "System prompt",
    });

    expect(response.status).toBe(499);
    expect(createThothAssistantText).not.toHaveBeenCalled();
  });
});
