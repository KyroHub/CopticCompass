import { normalizeCopticOcrScript } from "@/lib/ocr";
import { getPublicOcrErrorMessage } from "@/lib/ocrErrors";
import type { Language } from "@/types/i18n";

export type ProcessShenuteOcrImage = (formData: FormData) => Promise<string>;

export type ComposeShenuteOcrPromptOptions = {
  abortSignal?: AbortSignal;
  basePrompt: string;
  image: File;
  imageContextLabel: string;
  language: Language;
  maxOcrCharacters: number;
  processImage: ProcessShenuteOcrImage;
};

type ComposeShenuteOcrPromptResult =
  | {
      prompt: string;
      success: true;
    }
  | {
      cancelled: true;
      success: false;
    }
  | {
      cancelled?: false;
      error: string;
      success: false;
    };

function isAbortLikeError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const candidate = error as { message?: unknown; name?: unknown };
  if (candidate.name === "AbortError") {
    return true;
  }

  return (
    typeof candidate.message === "string" &&
    /\babort(?:ed)?\b/i.test(candidate.message)
  );
}

export function normalizeShenuteOcrText(text: string, maxCharacters: number) {
  return normalizeCopticOcrScript(text)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxCharacters);
}

export function buildShenuteImagePrompt({
  basePrompt,
  imageContextLabel,
  imageName,
  ocrText,
}: {
  basePrompt: string;
  imageContextLabel: string;
  imageName: string;
  ocrText: string;
}) {
  return [basePrompt, imageContextLabel, `Image: ${imageName}`, ocrText]
    .filter((part) => part.length > 0)
    .join("\n\n");
}

export async function composeShenuteOcrPrompt({
  abortSignal,
  basePrompt,
  image,
  imageContextLabel,
  language,
  maxOcrCharacters,
  processImage,
}: ComposeShenuteOcrPromptOptions): Promise<ComposeShenuteOcrPromptResult> {
  if (abortSignal?.aborted) {
    return {
      cancelled: true,
      success: false,
    };
  }

  try {
    const ocrFormData = new FormData();
    ocrFormData.append("file", image);
    const ocrText = await processImage(ocrFormData);

    if (abortSignal?.aborted) {
      return {
        cancelled: true,
        success: false,
      };
    }

    return {
      prompt: buildShenuteImagePrompt({
        basePrompt,
        imageContextLabel,
        imageName: image.name,
        ocrText: normalizeShenuteOcrText(ocrText, maxOcrCharacters),
      }),
      success: true,
    };
  } catch (error) {
    if (abortSignal?.aborted || isAbortLikeError(error)) {
      return {
        cancelled: true,
        success: false,
      };
    }

    return {
      error: getPublicOcrErrorMessage(error, language),
      success: false,
    };
  }
}
