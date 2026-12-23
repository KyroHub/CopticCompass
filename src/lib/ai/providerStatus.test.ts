import { describe, expect, it } from "vitest";

import { getAiProviderTokenStatus, hasAiProviderToken } from "./providerStatus";

describe("AI provider status primitives", () => {
  it("summarizes configured providers in display order while ignoring empty or missing tokens", () => {
    expect(
      getAiProviderTokenStatus({
        GEMINI_API_KEY: "gemini-token",
        HF_TOKEN: "hf-token",
        OPENROUTER_API_KEY: "",
      }),
    ).toEqual({
      configured: true,
      embeddingNote: "Provider token available",
      providerLabel: "Hugging Face + Gemini",
    });

    expect(
      getAiProviderTokenStatus({
        GEMINI_API_KEY: "",
        HF_TOKEN: undefined,
        OPENROUTER_API_KEY: "openrouter-token",
      }),
    ).toEqual({
      configured: true,
      embeddingNote: "Provider token available",
      providerLabel: "OpenRouter",
    });
  });

  it("summarizes the unconfigured provider state", () => {
    expect(getAiProviderTokenStatus({})).toEqual({
      configured: false,
      embeddingNote: "No provider token found",
      providerLabel: "No LLM providers configured",
    });
  });

  it("checks individual provider token availability", () => {
    const env = {
      GEMINI_API_KEY: "gemini-token",
      OPENROUTER_API_KEY: "",
      THOTH_API_KEY: "thoth-token",
    };

    expect(hasAiProviderToken(env, "gemini")).toBe(true);
    expect(hasAiProviderToken(env, "openrouter")).toBe(false);
    expect(hasAiProviderToken(env, "thoth")).toBe(true);
    expect(hasAiProviderToken(env, "hf")).toBe(false);
  });
});
