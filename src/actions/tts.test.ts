import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function loadTtsModule(options?: {
  hasProtection?: boolean;
  rateLimitOk?: boolean;
}) {
  vi.resetModules();

  const fetchMock = vi.fn().mockResolvedValue(
    new Response(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x01, 0x02]), {
      headers: { "content-type": "audio/wav" },
      status: 200,
    }),
  );
  const consumeRateLimitMock = vi.fn().mockResolvedValue({
    ok: options?.rateLimitOk ?? true,
    retryAfterMs: 30_000,
  });

  vi.stubGlobal("fetch", fetchMock);
  vi.doMock("@/lib/rateLimit", () => ({
    consumeRateLimit: consumeRateLimitMock,
    getClientRateLimitIdentifier: vi.fn().mockResolvedValue("tts-client"),
    hasAvailableRateLimitProtection: vi.fn(
      () => options?.hasProtection ?? true,
    ),
  }));

  const mod = await import("./tts");

  return { ...mod, consumeRateLimitMock, fetchMock };
}

describe("getPremiumAudio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects non-allowlisted voice IDs and non-string inputs before upstream fetch", async () => {
    const { fetchMock, getPremiumAudio } = await loadTtsModule();

    await expect(
      getPremiumAudio("pi", "arbitrary-voice-id", 0),
    ).rejects.toThrow("Invalid TTS synthesis request.");
    await expect(
      getPremiumAudio(null as unknown as string, "ar-EG-ShakirNeural", 0),
    ).rejects.toThrow("Invalid TTS synthesis request.");

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rate limits synthesis requests and clamps speech rate", async () => {
    const { consumeRateLimitMock, fetchMock, getPremiumAudio } =
      await loadTtsModule({ rateLimitOk: false });

    await expect(
      getPremiumAudio("pi", "ar-EG-ShakirNeural", 100),
    ).rejects.toThrow("Too many audio synthesis requests.");
    expect(consumeRateLimitMock).toHaveBeenCalledWith(
      expect.objectContaining({ namespace: "tts:premium" }),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
