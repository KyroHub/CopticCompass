const COPTIC_COMBINING_MARKS_REGEX =
  /[\u0300-\u036f\u0483-\u0489\u2CEF-\u2CF1\uFE20-\uFE2F]/g;
const COPTIC_ALTERNATE_KHEI_REGEX = /[\u03e6\u03e7]/g;
const COPTIC_KHEI_REGEX_FRAGMENT = "[\\u03e6\\u03e7Ⳳⳳ]";
const GREEK_SIGMA_REGEX_FRAGMENT = "[σς]";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Normalizes Coptic text for search so diacritic and khei glyph variants
 * resolve to the same canonical form.
 */
export function normalizeCopticSearchText(text: string): string {
  if (!text) {
    return "";
  }

  return text
    .normalize("NFD")
    .replace(COPTIC_COMBINING_MARKS_REGEX, "")
    .toLowerCase()
    .replace(COPTIC_ALTERNATE_KHEI_REGEX, "ⳳ")
    .trim();
}

/**
 * Builds a query regex that mirrors the dictionary search normalizer while
 * still matching the original stored glyphs in rendered text.
 */
export function buildCopticSearchRegex(query: string): RegExp | null {
  const normalizedQuery = normalizeCopticSearchText(query);

  if (normalizedQuery.length === 0) {
    return null;
  }

  const combiningChars =
    "[\\u0300-\\u036f\\u0483-\\u0489\\u2CEF-\\u2CF1\\uFE20-\\uFE2F]*";
  const pattern = Array.from(normalizedQuery)
    .map((char) => {
      if (char === "ⳳ") {
        return `${COPTIC_KHEI_REGEX_FRAGMENT}${combiningChars}`;
      }
      if (char === "σ" || char === "ς") {
        return `${GREEK_SIGMA_REGEX_FRAGMENT}${combiningChars}`;
      }
      return `${escapeRegExp(char)}${combiningChars}`;
    })
    .join("");

  return new RegExp(`(${pattern})`, "iu");
}
