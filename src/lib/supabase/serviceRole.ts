import "server-only";

import { createClient } from "@supabase/supabase-js";

import { assertServerOnly } from "@/lib/server/assertServerOnly";
import { getSupabaseRuntimeEnv } from "@/lib/supabase/config";
import type { Database } from "@/types/supabase";

/**
 * Returns the service-role Supabase environment only when both the public
 * runtime values and the private service-role key are configured.
 */
export function getSupabaseServiceRoleEnv() {
  const runtimeEnv = getSupabaseRuntimeEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!runtimeEnv || !serviceRoleKey) {
    return null;
  }

  return {
    url: runtimeEnv.url,
    serviceRoleKey,
  };
}

/**
 * Reports whether privileged Supabase service-role access is configured.
 */
export function hasSupabaseServiceRoleEnv() {
  return getSupabaseServiceRoleEnv() !== null;
}

/**
 * Creates the privileged Supabase client used by server-only background work
 * and administrative helpers.
 */
export function createServiceRoleClient() {
  assertServerOnly("createServiceRoleClient");

  const env = getSupabaseServiceRoleEnv();
  if (!env) {
    throw new Error(
      "Supabase service-role environment variables are not configured.",
    );
  }

  return createClient<Database>(env.url, env.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
