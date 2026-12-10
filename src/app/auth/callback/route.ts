import { NextResponse } from "next/server";

import { resolveSafeRedirectUrl } from "@/lib/safeRedirect";
import { getSiteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

/**
 * Exchanges the Supabase auth code and redirects either to the requested
 * in-app destination or to the login page with an auth failure state.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  const configuredSiteUrl =
    getSiteUrl() ?? new URL("https://www.copticcompass.com");
  const baseUrl = configuredSiteUrl.toString().endsWith("/")
    ? configuredSiteUrl.toString().slice(0, -1)
    : configuredSiteUrl.toString();

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(resolveSafeRedirectUrl(next, baseUrl));
    }
  }

  const loginUrl = new URL("/login", baseUrl);
  loginUrl.searchParams.set("state", "login-error");
  loginUrl.searchParams.set("messageType", "error");

  return NextResponse.redirect(loginUrl);
}
