import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import {
  getAuthUnavailableLoginPath,
  getLoginPath,
  getSupabaseRuntimeEnv,
} from "@/lib/supabase/config";
import {
  hasSupabaseAuthCookies,
  requiresAuthSessionProxy,
  usesOptionalAuthSessionProxy,
} from "@/lib/supabase/proxyRoutes";
import type { Database } from "@/types/supabase";

/**
 * Creates the forwarded middleware response while preserving any request
 * headers added upstream.
 */
function createForwardedResponse(requestHeaders: Headers) {
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

function resolveSessionProxyMode(
  request: NextRequest,
): "none" | "optional" | "required" {
  const { pathname } = request.nextUrl;
  if (requiresAuthSessionProxy(pathname)) {
    return "required";
  }

  if (
    usesOptionalAuthSessionProxy(pathname) &&
    hasSupabaseAuthCookies(request.cookies.getAll())
  ) {
    return "optional";
  }

  return "none";
}

/**
 * Refreshes the Supabase auth session for routes that require or optionally
 * consume server auth state, returning either the forwarded response (with
 * refreshed cookies attached) or the appropriate login redirect.
 */
export async function updateSession(
  request: NextRequest,
  requestHeaders?: Headers,
) {
  const forwardedRequestHeaders =
    requestHeaders ?? new Headers(request.headers);
  let supabaseResponse = createForwardedResponse(forwardedRequestHeaders);
  const proxyMode = resolveSessionProxyMode(request);

  if (proxyMode === "none") {
    return supabaseResponse;
  }

  const { pathname } = request.nextUrl;
  const requiresAuthSession = proxyMode === "required";
  const env = getSupabaseRuntimeEnv();
  if (!env) {
    return requiresAuthSession
      ? NextResponse.redirect(
          new URL(getAuthUnavailableLoginPath(pathname), request.url),
        )
      : supabaseResponse;
  }

  const supabase = createServerClient<Database>(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = createForwardedResponse(forwardedRequestHeaders);
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  /**
   * Refreshes the auth session before route gating so redirects and downstream
   * Server Components use current cookie state instead of rotated tokens.
   */
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && requiresAuthSession) {
    return NextResponse.redirect(new URL(getLoginPath(pathname), request.url));
  }

  return supabaseResponse;
}
