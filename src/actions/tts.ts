"use server";

import {
  consumeRateLimit,
  getClientRateLimitIdentifier,
  hasAvailableRateLimitProtection,
} from "@/lib/rateLimit";

/**
 * tts.ts
 * Server actions for Coptic TTS synthesis via external API.
 */

const TTS_BASE = "https://readipa.azurewebsites.net/api/RetrieveAudio";
const TTS_FETCH_TIMEOUT_MS = 15_000;
const TTS_MAX_IPA_LENGTH = 500;
const TTS_MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const TTS_RATE_LIMIT = 30;
const TTS_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const ALLOWED_TTS_VOICE_IDS = new Set([
  "ar-EG-SalmaNeural",
  "ar-EG-ShakirNeural",
  "el-GR-AthinaNeural",
  "el-GR-NestorasNeural",
  "el-GR-Stefanos",
  "en-US-AriaNeural",
  "en-US-JennyMultilingualV2Neural",
  "en-US-RyanMultilingualNeural",
]);

/** RIFF header (WAV) magic bytes. */
const WAV_MAGIC = [0x52, 0x49, 0x46, 0x46] as const;
/** ID3 header (MP3) magic bytes. */
const ID3_MAGIC = [0x49, 0x44, 0x33] as const;

function hasWavHeader(buffer: Buffer): boolean {
  return (
    buffer[0] === WAV_MAGIC[0] &&
    buffer[1] === WAV_MAGIC[1] &&
    buffer[2] === WAV_MAGIC[2] &&
    buffer[3] === WAV_MAGIC[3]
  );
}

function hasMpegHeader(buffer: Buffer): boolean {
  const isId3 =
    buffer[0] === ID3_MAGIC[0] &&
    buffer[1] === ID3_MAGIC[1] &&
    buffer[2] === ID3_MAGIC[2];
  const isAdts = buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0;
  return isId3 || isAdts;
}

/**
 * Detect the MIME type of audio data from magic bytes.
 * Returns `null` when no known audio signature is found.
 */
function detectMimeFromBuffer(buffer: Buffer): string | null {
  if (buffer.length <= 4) {
    return null;
  }

  if (hasWavHeader(buffer)) {
    return "audio/wav";
  }

  if (hasMpegHeader(buffer)) {
    return "audio/mpeg";
  }

  return null;
}

/**
 * Inspect `buffer` for a Base64-encoded audio payload the Azure API sometimes
 * returns instead of raw binary.  Returns the resolved `{ base64Audio, mimeType }`
 * when a known Base64 prefix is detected, or `null` otherwise.
 */
function tryResolveBase64Payload(
  buffer: Buffer,
): { base64Audio: string; mimeType: string } | null {
  const text = buffer.toString("utf8").trim();

  if (text.startsWith("UklGR")) {
    return { base64Audio: text, mimeType: "audio/wav" };
  }

  if (text.startsWith("//NEx") || text.startsWith("SUQz")) {
    return { base64Audio: text, mimeType: "audio/mpeg" };
  }

  if (
    text.startsWith('"UklGR') ||
    text.startsWith('"//NEx') ||
    text.startsWith('"SUQz')
  ) {
    return {
      base64Audio: text.replace(/(^"|"$)/g, ""),
      mimeType: text.includes("UklGR") ? "audio/wav" : "audio/mpeg",
    };
  }

  return null;
}

/**
 * Validate that `buffer` contains audio data rather than an error payload.
 * Throws a descriptive error when JSON or HTML is detected.
 */
function assertAudioPayload(buffer: Buffer): void {
  if (buffer.length === 0) {
    throw new Error("Received empty audio buffer from TTS API");
  }

  if (buffer[0] === 0x7b || buffer[0] === 0x5b) {
    const text = buffer.toString("utf8");
    throw new Error(`TTS API returned JSON instead of audio: ${text}`);
  }

  if (buffer[0] === 0x3c) {
    const text = buffer.toString("utf8", 0, Math.min(buffer.length, 500));
    throw new Error(`TTS API returned HTML instead of audio: ${text}`);
  }
}

/** Return a fallback MIME when the server provided something unhelpful. */
function normalizeMimeType(raw: string): string {
  if (
    !raw ||
    raw === "application/octet-stream" ||
    raw.includes("json") ||
    raw.includes("text")
  ) {
    return "audio/mpeg";
  }

  return raw;
}

function validateTtsRequest(
  ipaText: unknown,
  voiceId: unknown,
  rate: unknown,
): { clampedRate: number; sanitizedIpa: string; voiceId: string } {
  if (
    typeof ipaText !== "string" ||
    typeof voiceId !== "string" ||
    !ALLOWED_TTS_VOICE_IDS.has(voiceId)
  ) {
    throw new Error("Invalid TTS synthesis request.");
  }

  const numericRate =
    typeof rate === "number" && Number.isFinite(rate) ? rate : 0;
  const clampedRate = Math.min(50, Math.max(-50, Math.trunc(numericRate)));
  const sanitizedIpa = ipaText
    .replace(
      /[^\p{L}\s\u0250-\u02AF\u02B0-\u02FF\u0300-\u036F\u1D00-\u1D7F\u1D80-\u1DBF\u1E00-\u1EFF\u2070-\u209F\u2016\u203F\.]/gu,
      "",
    )
    .trim();

  if (!sanitizedIpa || sanitizedIpa.length > TTS_MAX_IPA_LENGTH) {
    throw new Error("Invalid TTS synthesis request.");
  }

  return { clampedRate, sanitizedIpa, voiceId };
}

async function enforceTtsRateLimit(): Promise<void> {
  if (!hasAvailableRateLimitProtection()) {
    throw new Error("TTS service is temporarily unavailable.");
  }

  let limitResultOk = false;
  try {
    const identifier = await getClientRateLimitIdentifier();
    const limitResult = await consumeRateLimit({
      identifier,
      limit: TTS_RATE_LIMIT,
      namespace: "tts:premium",
      windowMs: TTS_RATE_LIMIT_WINDOW_MS,
    });
    limitResultOk = limitResult.ok;
  } catch (error) {
    console.error("TTS rate-limit check failed:", error);
    throw new Error("TTS service is temporarily unavailable.");
  }

  if (!limitResultOk) {
    throw new Error("Too many audio synthesis requests. Please wait a moment.");
  }
}

/**
 * Fetch synthesized audio for an IPA string from the external API.
 * Returns a Base64 encoded string of the MP3/WAV audio.
 */
export async function getPremiumAudio(
  ipaText: string,
  voiceId: string,
  rate: number = 0,
): Promise<{ base64Audio: string; mimeType: string }> {
  const {
    clampedRate,
    sanitizedIpa,
    voiceId: safeVoiceId,
  } = validateTtsRequest(ipaText, voiceId, rate);
  await enforceTtsRateLimit();

  const params = new URLSearchParams({
    words: sanitizedIpa,
    voice: safeVoiceId,
    rate: String(clampedRate),
  });

  const url = `${TTS_BASE}?${params.toString()}`;

  try {
    const response = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(TTS_FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} - ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > TTS_MAX_AUDIO_BYTES) {
      throw new Error("Audio payload exceeded size limit.");
    }
    const buffer = Buffer.from(arrayBuffer);

    assertAudioPayload(buffer);

    // The Azure API may return audio already encoded as a Base64 string.
    const resolved = tryResolveBase64Payload(buffer);
    if (resolved) {
      return resolved;
    }

    const mimeType =
      detectMimeFromBuffer(buffer) ??
      normalizeMimeType(response.headers.get("content-type") || "");
    const base64Audio = buffer.toString("base64");

    return { base64Audio, mimeType };
  } catch (error) {
    console.error("[getPremiumAudio] Failed to fetch audio:", error);
    throw new Error("Failed to synthesize premium audio.");
  }
}
