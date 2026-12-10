const HTML_TAG_BOUNDARY_CHARS = new Set([
  ">",
  "/",
  " ",
  "\t",
  "\n",
  "\r",
  "\f",
]);

const BASIC_HTML_ENTITIES: Record<string, string> = {
  "#39": "'",
  amp: "&",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

function findHtmlTagMatch(
  lowerValue: string,
  prefix: string,
  fromIndex: number,
) {
  let searchIndex = fromIndex;
  while (searchIndex < lowerValue.length) {
    const matchIndex = lowerValue.indexOf(prefix, searchIndex);
    if (matchIndex === -1) {
      return -1;
    }

    const boundary = lowerValue[matchIndex + prefix.length];
    if (boundary === undefined || HTML_TAG_BOUNDARY_CHARS.has(boundary)) {
      return matchIndex;
    }

    searchIndex = matchIndex + prefix.length;
  }

  return -1;
}

function findNamedElementBlockEnd(
  lowerValue: string,
  tagName: string,
  openIndex: number,
) {
  const openTagEnd = lowerValue.indexOf(">", openIndex + 1 + tagName.length);
  if (openTagEnd === -1) {
    return lowerValue.length;
  }

  const closePrefix = `</${tagName}`;
  const closeTagStart = findHtmlTagMatch(
    lowerValue,
    closePrefix,
    openTagEnd + 1,
  );
  if (closeTagStart === -1) {
    return lowerValue.length;
  }

  const closeTagEnd = lowerValue.indexOf(
    ">",
    closeTagStart + closePrefix.length,
  );
  return closeTagEnd === -1 ? lowerValue.length : closeTagEnd + 1;
}

function stripNamedElementBlocksOnce(
  value: string,
  tagName: "script" | "style",
) {
  const lowerValue = value.toLowerCase();
  const openPrefix = `<${tagName}`;
  let cursor = 0;
  let result = "";

  while (cursor < value.length) {
    const openIndex = findHtmlTagMatch(lowerValue, openPrefix, cursor);
    if (openIndex === -1) {
      return cursor === 0 ? value : result + value.slice(cursor);
    }

    const blockEnd = findNamedElementBlockEnd(lowerValue, tagName, openIndex);
    result += `${value.slice(cursor, openIndex)} `;
    cursor = blockEnd;
  }

  return result;
}

/**
 * Removes `<script>` and `<style>` element blocks (including malformed closing
 * tags such as `</script >` or truncated trailing blocks) until no blocks
 * remain, without relying on HTML tag-filtering regular expressions.
 */
export function stripScriptAndStyleBlocks(input: string) {
  let current = input;
  let previous = "";

  while (current !== previous) {
    previous = current;
    current = stripNamedElementBlocksOnce(current, "script");
    current = stripNamedElementBlocksOnce(current, "style");
  }

  return current;
}

function stripAngleBracketTagsOnce(
  value: string,
  resolveReplacement: (rawTag: string) => string,
) {
  let cursor = 0;
  let result = "";

  while (cursor < value.length) {
    const openIndex = value.indexOf("<", cursor);
    if (openIndex === -1) {
      return cursor === 0 ? value : result + value.slice(cursor);
    }

    const closeIndex = value.indexOf(">", openIndex + 1);
    if (closeIndex === -1) {
      return result + value.slice(cursor);
    }

    const nestedOpenIndex = value.indexOf("<", openIndex + 1);
    if (nestedOpenIndex !== -1 && nestedOpenIndex < closeIndex) {
      result += value.slice(cursor, nestedOpenIndex);
      cursor = nestedOpenIndex;
      continue;
    }

    const rawTag = value.slice(openIndex, closeIndex + 1);
    result += value.slice(cursor, openIndex) + resolveReplacement(rawTag);
    cursor = closeIndex + 1;
  }

  return result;
}

function stripTagsToFixpoint(
  input: string,
  resolveReplacement: (rawTag: string) => string,
) {
  let current = input;
  let previous = "";

  while (current !== previous) {
    previous = current;
    current = stripAngleBracketTagsOnce(current, resolveReplacement);
  }

  return current;
}

/**
 * Iteratively strips angle-bracket markup fragments until fixpoint so nested
 * fragments such as `<i<b>>` cannot reassemble into surviving tags.
 */
export function stripHtmlTags(input: string, replacement: "" | " " = "") {
  return stripTagsToFixpoint(input, () => replacement);
}

function isLineBreakHtmlTag(rawTag: string) {
  const inner = rawTag.slice(1, -1).trim().toLowerCase();
  if (inner.startsWith("br") || inner.startsWith("/p")) {
    const boundary = inner[2];
    return boundary === undefined || HTML_TAG_BOUNDARY_CHARS.has(boundary);
  }

  return false;
}

function decodeBasicHtmlEntities(value: string) {
  return value.replace(
    /&(#39|amp|gt|lt|nbsp|quot);/gi,
    (match, entity: string) =>
      BASIC_HTML_ENTITIES[entity.toLowerCase()] ?? match,
  );
}

/**
 * Collapses repeated whitespace and trims surrounding space without applying
 * domain-specific validation or formatting.
 */
export function normalizeWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Converts a small HTML-ish fragment into readable plain text. Tags are
 * stripped iteratively and basic HTML entities are decoded in a single pass so
 * double-encoded entities such as `&amp;lt;` are never double-unescaped.
 */
export function stripHtml(input: string) {
  const withoutTags = stripTagsToFixpoint(input, (rawTag) =>
    isLineBreakHtmlTag(rawTag) ? "\n" : " ",
  );

  return decodeBasicHtmlEntities(withoutTags).trim();
}

export function toStringArray(value: unknown, maxItems = 24) {
  if (!Array.isArray(value)) {
    return [] as string[];
  }

  const unique = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "string") {
      continue;
    }

    const normalized = normalizeWhitespace(entry).slice(0, 120);
    if (!normalized) {
      continue;
    }

    unique.add(normalized);
    if (unique.size >= maxItems) {
      break;
    }
  }

  return Array.from(unique);
}

export function splitIntoSemanticSegments(value: string) {
  return value
    .split(/\n{2,}|(?<=[.!?])\s+/u)
    .map((segment) => normalizeWhitespace(segment))
    .filter((segment) => segment.length > 0);
}
