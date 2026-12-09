const UNSAFE_REDIRECT_CHAR_PATTERN = /[\u0000-\u001F\u007F\\]|%5c/i;
const INTERNAL_PARSE_BASE_ORIGIN = "https://www.copticcompass.com";

/**
 * Validates that a candidate string is a strictly same-origin relative path
 * (rejecting scheme-relative `//`, WHATWG backslash `/\evil.com`, and control
 * characters) and returns the normalized path + query + hash, or `null`.
 */
export function getSafeInternalRedirectPath(candidate: unknown): string | null {
  if (
    typeof candidate !== "string" ||
    candidate.length === 0 ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    UNSAFE_REDIRECT_CHAR_PATTERN.test(candidate)
  ) {
    return null;
  }

  try {
    const resolved = new URL(candidate, INTERNAL_PARSE_BASE_ORIGIN);
    if (resolved.origin !== INTERNAL_PARSE_BASE_ORIGIN) {
      return null;
    }

    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return null;
  }
}

/**
 * Resolves a relative redirect path or falls back to `fallbackPath` when the
 * input is missing or points outside the application origin.
 */
export function resolveSafeRedirectPath(
  candidate: unknown,
  fallbackPath = "/dashboard",
): string {
  return getSafeInternalRedirectPath(candidate) ?? fallbackPath;
}

/**
 * Resolves either a safe internal path or an exact same-origin absolute URL
 * against `baseUrl`, falling back to `fallbackPath` on `baseUrl`.
 */
export function resolveSafeRedirectUrl(
  candidate: string,
  baseUrl: string,
  fallbackPath = "/dashboard",
): URL {
  const base = new URL(baseUrl);
  const fallbackUrl = new URL(fallbackPath, base);

  if (!candidate || UNSAFE_REDIRECT_CHAR_PATTERN.test(candidate)) {
    return fallbackUrl;
  }

  const internalPath = getSafeInternalRedirectPath(candidate);
  if (internalPath) {
    return new URL(internalPath, base);
  }

  if (candidate.startsWith("/")) {
    return fallbackUrl;
  }

  try {
    const targetUrl = new URL(candidate);
    if (targetUrl.origin === base.origin) {
      return targetUrl;
    }
  } catch {
    return fallbackUrl;
  }

  return fallbackUrl;
}
