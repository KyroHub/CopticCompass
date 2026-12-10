import "server-only";

type GradioLikeClient = {
  predict(endpoint: string, payload: Record<string, unknown>): Promise<unknown>;
};

type CopticDialect = "Bohairic" | "Sahidic";
type NMTTranslationDirection = "coptic-to-english" | "english-to-coptic";

export type NMTTranslationRequest = {
  dialect: CopticDialect;
  direction: NMTTranslationDirection;
  originalPrompt: string;
  textToTranslate: string;
};

export type NMTTranslationSuggestion = NMTTranslationRequest & {
  confidence: number | null;
  confidenceLabel: string | null;
  endpoint: "/translate_cop_to_en" | "/translate_en_to_cop";
  modelId: string;
  translatedText: string;
};

type GradioPredictionResponse = {
  data?: unknown;
};

type GlobalWithTranslatorClient = typeof globalThis & {
  __copticTranslatorClientPromise?: Promise<GradioLikeClient>;
};

const DEFAULT_TRANSLATOR_SPACE =
  process.env.NMT_TRANSLATOR_SPACE ??
  "georgtawadrous/english-coptic-translator";
const NMT_TRANSLATOR_TIMEOUT_MS = Number(
  process.env.NMT_TRANSLATOR_TIMEOUT_MS ?? "20000",
);

function normalizeWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<T>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(
        new Error(
          `NMT translator timed out after ${timeoutMs}ms while waiting for Gradio.`,
        ),
      );
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  });
}

function parsePredictionResponse(
  response: unknown,
): Pick<
  NMTTranslationSuggestion,
  "confidence" | "confidenceLabel" | "translatedText"
> | null {
  if (!response || typeof response !== "object") {
    return null;
  }

  const candidate = response as GradioPredictionResponse;
  if (!Array.isArray(candidate.data) || candidate.data.length === 0) {
    return null;
  }

  const translatedText =
    typeof candidate.data[0] === "string"
      ? normalizeWhitespace(candidate.data[0])
      : "";
  const confidenceLabel =
    typeof candidate.data[1] === "string"
      ? normalizeWhitespace(candidate.data[1])
      : null;

  if (!translatedText) {
    return null;
  }

  return {
    confidence: parseTranslationConfidence(confidenceLabel),
    confidenceLabel,
    translatedText,
  };
}

function isSuspiciousTranslationText(value: string) {
  const normalizedWords =
    value.toLowerCase().match(/[a-z\u03e2-\u03ef\u2c80-\u2cff]+/gu) ?? [];
  if (normalizedWords.length >= 4 && new Set(normalizedWords).size === 1) {
    return true;
  }

  return /^[?!.,\s]+$/.test(value);
}

async function createTranslatorClient(): Promise<GradioLikeClient> {
  const { Client } = await import("@gradio/client");
  return Client.connect(DEFAULT_TRANSLATOR_SPACE);
}

async function getTranslatorClient() {
  const globalWithTranslator = globalThis as GlobalWithTranslatorClient;

  if (!globalWithTranslator.__copticTranslatorClientPromise) {
    globalWithTranslator.__copticTranslatorClientPromise =
      createTranslatorClient().catch((error) => {
        globalWithTranslator.__copticTranslatorClientPromise = undefined;
        throw error;
      });
  }

  return globalWithTranslator.__copticTranslatorClientPromise;
}

export function parseTranslationConfidence(value: string | null) {
  const match = value?.match(/([0-9]+(?:\.[0-9]+)?)%/);
  if (!match) {
    return null;
  }

  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  return parsed / 100;
}

export async function requestNMTTranslation(
  request: NMTTranslationRequest,
): Promise<NMTTranslationSuggestion | null> {
  const client = await getTranslatorClient();
  const endpoint =
    request.direction === "english-to-coptic"
      ? "/translate_en_to_cop"
      : "/translate_cop_to_en";
  const payload =
    request.direction === "english-to-coptic"
      ? {
          dialect: request.dialect,
          english_text: request.textToTranslate,
          show_confidence: true,
        }
      : {
          coptic_text: request.textToTranslate,
          dialect: request.dialect,
          show_confidence: true,
        };

  const rawResponse = await withTimeout(
    client.predict(endpoint, payload),
    NMT_TRANSLATOR_TIMEOUT_MS,
  );
  console.warn(`[NMT] Raw response from ${endpoint}:`, rawResponse);
  const parsed = parsePredictionResponse(rawResponse);

  if (!parsed) {
    console.warn(`[NMT] No valid response parsed from ${endpoint}`);
    return null;
  }

  if (isSuspiciousTranslationText(parsed.translatedText)) {
    console.warn(
      `[NMT] Suspicious translation text rejected: "${parsed.translatedText}"`,
    );
    return null;
  }

  return {
    ...request,
    ...parsed,
    endpoint,
    modelId: DEFAULT_TRANSLATOR_SPACE,
  };
}
