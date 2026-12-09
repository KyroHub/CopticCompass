"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDashboardPath } from "@/lib/locale";
import {
  consumeRateLimit,
  getClientRateLimitIdentifier,
  getSensitiveRateLimitIdentifier,
  hasAvailableRateLimitProtection,
} from "@/lib/rateLimit";
import { resolveSafeRedirectPath } from "@/lib/safeRedirect";
import { revalidateDashboardPaths } from "@/lib/server/revalidation";
import { getSiteUrl } from "@/lib/site";
import {
  getAuthUnavailableLoginPath,
  getLoginPath,
  hasSupabaseRuntimeEnv,
} from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  getFormLanguage,
  getFormString,
  hasLengthInRange,
  isValidEmail,
  normalizeWhitespace,
} from "@/lib/validation";
import type { Language } from "@/types/i18n";

function getDefaultDashboardRedirect(formData?: FormData) {
  if (!(formData instanceof FormData)) {
    return "/dashboard";
  }

  return getFormLanguage(formData) === "nl"
    ? getDashboardPath("nl")
    : "/dashboard";
}

/**
 * Accepts only same-origin path redirects from form submissions and falls back
 * to the localized dashboard when the target is missing or unsafe.
 */
function getSafeRedirectTarget(
  value: FormDataEntryValue | null,
  formData?: FormData,
) {
  return resolveSafeRedirectPath(value, getDefaultDashboardRedirect(formData));
}

async function consumeAuthAttemptRateLimits(options: {
  email: string;
  limit: number;
  namespace: string;
  windowMs: number;
}) {
  const clientIdentifier = await getClientRateLimitIdentifier();
  const clientLimit = await consumeRateLimit({
    identifier: clientIdentifier,
    limit: options.limit,
    namespace: options.namespace,
    windowMs: options.windowMs,
  });

  if (!clientLimit.ok) {
    return false;
  }

  const emailLimit = await consumeRateLimit({
    identifier: getSensitiveRateLimitIdentifier(options.email),
    limit: options.limit,
    namespace: `${options.namespace}:email`,
    windowMs: options.windowMs,
  });

  return emailLimit.ok;
}

/**
 * Normalizes the submitted auth email into the lowercase form used by Supabase
 * login, signup, and password-reset actions.
 */
function getNormalizedEmail(formData: FormData) {
  return normalizeWhitespace(getFormString(formData, "email")).toLowerCase();
}

function getPassword(formData: FormData) {
  return getFormString(formData, "password");
}

/**
 * Resolves the trusted app origin used for auth redirect callbacks and strips
 * any trailing slash before it is embedded into provider URLs.
 */
function getTrustedAuthBaseUrl() {
  const baseUrl = getSiteUrl()?.toString() ?? "https://www.copticcompass.com";
  return baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
}

type PasswordUpdateResult =
  | { success: true }
  | {
      success: false;
      code:
        | "auth-unavailable"
        | "invalid-input"
        | "rate-limited"
        | "not-authenticated"
        | "update-error";
      message: string;
    };
type DashboardPasswordUpdateState =
  | { success: true }
  | {
      success: false;
      error: string;
    };

const PASSWORD_UPDATE_COPY: Record<
  Language,
  {
    authUnavailable: string;
    invalidInput: string;
    mismatch: string;
    notAuthenticated: string;
    rateLimited: string;
    updateError: string;
  }
> = {
  en: {
    authUnavailable: "Authentication is currently unavailable.",
    invalidInput: "Password must be at least 8 characters long.",
    mismatch: "Passwords do not match.",
    notAuthenticated: "You must be logged in to update your password.",
    rateLimited: "Too many attempts. Please wait a bit before trying again.",
    updateError:
      "Could not update your password. The current session may have expired.",
  },
  nl: {
    authUnavailable: "Authenticatie is momenteel niet beschikbaar.",
    invalidInput: "Het wachtwoord moet minimaal 8 tekens bevatten.",
    mismatch: "De wachtwoorden komen niet overeen.",
    notAuthenticated: "U moet ingelogd zijn om uw wachtwoord bij te werken.",
    rateLimited: "Te veel pogingen. Wacht even en probeer het opnieuw.",
    updateError:
      "Uw wachtwoord kon niet worden bijgewerkt. Uw huidige sessie is mogelijk verlopen.",
  },
};

/**
 * Updates the currently authenticated user's password after validating input
 * and enforcing the shared password-update rate limit.
 */
async function updatePasswordWithResult(
  password: string,
  language: Language = "en",
): Promise<PasswordUpdateResult> {
  const copy = PASSWORD_UPDATE_COPY[language];
  if (!hasSupabaseRuntimeEnv()) {
    return {
      success: false,
      code: "auth-unavailable",
      message: copy.authUnavailable,
    };
  }

  if (!hasLengthInRange(password, { min: 8, max: 128 })) {
    return {
      success: false,
      code: "invalid-input",
      message: copy.invalidInput,
    };
  }

  if (!hasAvailableRateLimitProtection()) {
    return {
      success: false,
      code: "auth-unavailable",
      message: copy.authUnavailable,
    };
  }

  const clientIdentifier = await getClientRateLimitIdentifier();
  const updateRateLimit = await consumeRateLimit({
    identifier: clientIdentifier,
    limit: 5,
    namespace: "auth:update",
    windowMs: 60 * 60 * 1000,
  });

  if (!updateRateLimit.ok) {
    return {
      success: false,
      code: "rate-limited",
      message: copy.rateLimited,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      code: "not-authenticated",
      message: copy.notAuthenticated,
    };
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return {
      success: false,
      code: "update-error",
      message: copy.updateError,
    };
  }

  revalidatePath("/", "layout");
  revalidateDashboardPaths();
  return { success: true };
}

/**
 * Signs a user in with email and password, rate-limiting the attempt and then
 * redirecting to either the requested page or a login-state error.
 */
export async function login(formData: FormData): Promise<void> {
  const redirectTo = getSafeRedirectTarget(
    formData.get("redirectTo"),
    formData,
  );
  const email = getNormalizedEmail(formData);
  const password = getPassword(formData);

  if (!hasSupabaseRuntimeEnv()) {
    redirect(getAuthUnavailableLoginPath(redirectTo));
  }

  if (
    !isValidEmail(email) ||
    !hasLengthInRange(password, { min: 1, max: 128 })
  ) {
    redirect(
      `/login?state=login-invalid-input&messageType=error&redirect_to=${encodeURIComponent(redirectTo)}`,
    );
  }

  if (!hasAvailableRateLimitProtection()) {
    redirect(getAuthUnavailableLoginPath(redirectTo));
  }

  const loginAllowed = await consumeAuthAttemptRateLimits({
    email,
    limit: 5,
    namespace: "auth:login",
    windowMs: 10 * 60 * 1000,
  });

  if (!loginAllowed) {
    redirect(
      `/login?state=login-rate-limited&messageType=error&redirect_to=${encodeURIComponent(redirectTo)}`,
    );
  }

  const supabase = await createClient();
  const data = {
    email,
    password,
  };

  const { error } = await supabase.auth.signInWithPassword(data);

  if (error) {
    redirect(
      `/login?state=login-error&messageType=error&redirect_to=${encodeURIComponent(redirectTo)}`,
    );
  }

  revalidatePath("/", "layout");
  redirect(redirectTo);
}

/**
 * Creates an email/password account and redirects either to the confirmation
 * flow or directly to the requested app page when Supabase returns a session.
 */
export async function signup(formData: FormData): Promise<void> {
  const redirectTo = getSafeRedirectTarget(
    formData.get("redirectTo"),
    formData,
  );

  if (!hasSupabaseRuntimeEnv()) {
    redirect(getAuthUnavailableLoginPath(redirectTo));
  }

  const loginUrl = new URL("/login", getTrustedAuthBaseUrl());
  loginUrl.searchParams.set("state", "signup-confirmed");
  loginUrl.searchParams.set("messageType", "success");
  loginUrl.searchParams.set("redirect_to", redirectTo);
  const email = getNormalizedEmail(formData);
  const password = getPassword(formData);

  if (
    !isValidEmail(email) ||
    !hasLengthInRange(password, { min: 8, max: 128 })
  ) {
    redirect(
      `/login?state=signup-invalid-input&messageType=error&redirect_to=${encodeURIComponent(redirectTo)}`,
    );
  }

  if (!hasAvailableRateLimitProtection()) {
    redirect(getAuthUnavailableLoginPath(redirectTo));
  }

  const signupAllowed = await consumeAuthAttemptRateLimits({
    email,
    limit: 3,
    namespace: "auth:signup",
    windowMs: 60 * 60 * 1000,
  });

  if (!signupAllowed) {
    redirect(
      `/login?state=signup-rate-limited&messageType=error&redirect_to=${encodeURIComponent(redirectTo)}`,
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: loginUrl.toString(),
    },
  });

  if (error) {
    redirect(
      `/login?state=signup-error&messageType=error&redirect_to=${encodeURIComponent(redirectTo)}`,
    );
  }

  if (!data.session) {
    redirect(
      `/login?state=signup-check-email&messageType=success&redirect_to=${encodeURIComponent(redirectTo)}`,
    );
  }

  revalidatePath("/", "layout");
  redirect(redirectTo);
}

/**
 * Signs the current user out and redirects back to the login flow for the
 * chosen destination.
 */
export async function logout(formData?: FormData): Promise<void> {
  const redirectTo =
    formData instanceof FormData
      ? getSafeRedirectTarget(formData.get("redirectTo"), formData)
      : "/dashboard";

  if (!hasSupabaseRuntimeEnv()) {
    redirect(getAuthUnavailableLoginPath(redirectTo));
  }

  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect(getLoginPath(redirectTo));
}

/**
 * Starts the password-reset email flow after validating the email address and
 * applying the shared reset rate limit.
 */
export async function resetPassword(formData: FormData): Promise<void> {
  if (!hasSupabaseRuntimeEnv()) {
    redirect(getAuthUnavailableLoginPath());
  }

  const email = getNormalizedEmail(formData);
  if (!isValidEmail(email)) {
    redirect("/forgot-password?state=forgot-invalid-input&messageType=error");
  }

  if (!hasAvailableRateLimitProtection()) {
    redirect(getAuthUnavailableLoginPath());
  }

  const resetAllowed = await consumeAuthAttemptRateLimits({
    email,
    limit: 3,
    namespace: "auth:reset",
    windowMs: 60 * 60 * 1000,
  });

  if (!resetAllowed) {
    redirect("/forgot-password?state=forgot-rate-limited&messageType=error");
  }

  const supabase = await createClient();
  const baseUrl = getTrustedAuthBaseUrl();

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${baseUrl}/auth/callback?next=/update-password`,
  });

  if (error) {
    redirect("/forgot-password?state=forgot-error&messageType=error");
  }

  redirect("/forgot-password?state=forgot-success&messageType=success");
}

/**
 * Handles password updates from the standalone reset-password route and maps
 * each failure state to the corresponding redirect message.
 */
export async function updatePassword(formData: FormData): Promise<void> {
  const language = getFormLanguage(formData);
  const password = getPassword(formData);
  const result = await updatePasswordWithResult(password, language);

  if (!result.success) {
    if (result.code === "auth-unavailable") {
      redirect(getAuthUnavailableLoginPath());
    }

    if (result.code === "invalid-input") {
      redirect("/update-password?state=update-invalid-input&messageType=error");
    }

    if (result.code === "rate-limited") {
      redirect("/update-password?state=update-rate-limited&messageType=error");
    }

    if (result.code === "not-authenticated") {
      redirect("/login?state=login-error&messageType=error");
    }

    redirect("/update-password?state=update-error&messageType=error");
  }

  redirect(getDefaultDashboardRedirect(formData));
}

/**
 * Updates the password from the authenticated dashboard profile flow and
 * returns a structured state instead of redirecting the current page.
 */
export async function updatePasswordFromDashboard(
  formData: FormData,
): Promise<DashboardPasswordUpdateState> {
  const language = getFormLanguage(formData);
  const password = getPassword(formData);
  const confirmPassword = getFormString(formData, "confirm_password");

  if (password !== confirmPassword) {
    return {
      success: false,
      error: PASSWORD_UPDATE_COPY[language].mismatch,
    };
  }

  const result = await updatePasswordWithResult(password, language);

  if (!result.success) {
    return {
      success: false,
      error: result.message,
    };
  }

  return { success: true };
}

/**
 * Starts the Google OAuth sign-in flow and redirects the browser to the
 * provider authorization URL returned by Supabase.
 */
export async function signInWithGoogle(formData: FormData): Promise<void> {
  const redirectTo = getSafeRedirectTarget(
    formData.get("redirectTo"),
    formData,
  );

  if (!hasSupabaseRuntimeEnv()) {
    redirect(getAuthUnavailableLoginPath(redirectTo));
  }

  if (!hasAvailableRateLimitProtection()) {
    redirect(getAuthUnavailableLoginPath(redirectTo));
  }

  const clientIdentifier = await getClientRateLimitIdentifier();
  const oauthRateLimit = await consumeRateLimit({
    identifier: clientIdentifier,
    limit: 10,
    namespace: "auth:oauth",
    windowMs: 10 * 60 * 1000,
  });

  if (!oauthRateLimit.ok) {
    redirect(
      `/login?state=login-rate-limited&messageType=error&redirect_to=${encodeURIComponent(redirectTo)}`,
    );
  }

  const supabase = await createClient();
  const baseUrl = getTrustedAuthBaseUrl();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${baseUrl}/auth/callback?next=${encodeURIComponent(redirectTo)}`,
    },
  });

  if (error) {
    redirect(
      `/login?state=login-error&messageType=error&redirect_to=${encodeURIComponent(redirectTo)}`,
    );
  }

  if (data?.url) {
    redirect(data.url);
  }

  redirect(
    `/login?state=login-error&messageType=error&redirect_to=${encodeURIComponent(redirectTo)}`,
  );
}
