import { stripLocaleFromPathname } from "@/lib/locale";

const AUTH_SESSION_ROUTES = ["/admin", "/dashboard"] as const;
const OPTIONAL_AUTH_SESSION_ROUTES = ["/practice"] as const;

/**
 * Returns whether the pathname requires an authenticated Supabase session in
 * the proxy before reaching the page or route handler.
 */
export function requiresAuthSessionProxy(pathname: string) {
  const normalizedPathname = stripLocaleFromPathname(pathname);

  if (normalizedPathname === "/update-password") {
    return true;
  }

  return AUTH_SESSION_ROUTES.some((route) => normalizedPathname === route);
}

/**
 * Returns whether the pathname supports anonymous access while still reading
 * server auth state in RSCs (so present auth cookies must be refreshed in the
 * proxy before rendering to avoid single-use refresh-token burn).
 */
export function usesOptionalAuthSessionProxy(pathname: string) {
  const normalizedPathname = stripLocaleFromPathname(pathname);

  return OPTIONAL_AUTH_SESSION_ROUTES.some(
    (route) => normalizedPathname === route,
  );
}

/**
 * Reports whether incoming request cookies include any Supabase auth cookie.
 */
export function hasSupabaseAuthCookies(
  cookies: ReadonlyArray<{ name: string }>,
) {
  return cookies.some((cookie) => cookie.name.startsWith("sb-"));
}
