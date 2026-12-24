const COPTIC_BASE_CLASS = "\\u03E2-\\u03EF\\u2C80-\\u2CFF";
const COPTIC_COMBINING_CLASS =
  "\\u0300-\\u036F\\u0483-\\u0489\\u2CEF-\\u2CF1\\uFE20-\\uFE2F";
const COPTIC_WORD_CLUSTER = `(?:[${COPTIC_BASE_CLASS}][${COPTIC_BASE_CLASS}${COPTIC_COMBINING_CLASS}•=†~⌈⌋-]*|\\u25CC[${COPTIC_COMBINING_CLASS}]+|[⳩⳨⳧⳾⁘])`;

const COPTIC_SCRIPT_RUN_REGEX = new RegExp(
  `(${COPTIC_WORD_CLUSTER}(?:(?:[ \\t]+|/)${COPTIC_WORD_CLUSTER})*)`,
  "g",
);

type DualScriptTextSegment = {
  isCoptic: boolean;
  text: string;
};

/**
 * Splits a plain text string into Latin/UI (`Manrope`) and Coptic (`Antinoou`)
 * runs while keeping combining jinkims, overbars, and morpheme markers attached
 * to their Coptic base glyphs in one shaping run.
 */
export function splitDualScriptText(text: string): DualScriptTextSegment[] {
  if (!text) {
    return [];
  }

  const parts = text.split(COPTIC_SCRIPT_RUN_REGEX);
  const segments: DualScriptTextSegment[] = [];

  parts.forEach((part, index) => {
    if (!part) {
      return;
    }

    segments.push({
      isCoptic: index % 2 === 1,
      text: part,
    });
  });

  return segments;
}
