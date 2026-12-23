import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const read = (relPath: string) =>
  fs.readFileSync(path.join(process.cwd(), relPath), "utf8");

const setup = read("supabase/setup.sql");

function expectAll(source: string, tokens: readonly string[]) {
  for (const token of tokens) {
    expect(source).toContain(token);
  }
}

function fnBody(name: string) {
  const start = setup.indexOf(`create or replace function public.${name}(`);
  const end = setup.indexOf("$$;", start);
  expect(start, name).toBeGreaterThanOrEqual(0);
  expect(end, name).toBeGreaterThan(start);
  return setup.slice(start, end + 3);
}

function policyBody(name: string) {
  const start = setup.indexOf(`create policy "${name}"`);
  const end = setup.indexOf(";", start);
  expect(start, name).toBeGreaterThanOrEqual(0);
  expect(end, name).toBeGreaterThan(start);
  return setup.slice(start, end + 1);
}

const EXPECTED_TABLES = `
  profiles submissions contact_messages
  notification_events notification_deliveries notification_email_jobs notification_email_job_audit_events
  audience_contacts audience_contact_sync_state audience_opt_in_requests audience_preference_requests
  audience_consent_events audience_suppressions provider_webhook_events
  content_releases content_release_items content_release_targets
  lesson_progress section_progress lesson_bookmarks lesson_notes
  entry_favorites entry_reports chat_feedback_events coptic_documents
  practice_items practice_reviews chat_sessions chat_messages
  distill_runs distill_examples distill_preferences distill_eval_cases distill_eval_results
`
  .trim()
  .split(/\s+/);

const EXPECTED_FUNCTIONS = `
  handle_new_user is_admin protect_profile_role
  enqueue_notification_email_job queue_content_release_delivery_with_targets
  claim_notification_email_jobs retry_notification_email_job run_mailing_retention
  apply_audience_preferences confirm_audience_opt_in_request apply_audience_preference_request
  match_coptic_documents invoke_notification_email_worker invoke_profile_signup_alert
`
  .trim()
  .split(/\s+/);

describe("schema and notification security guardrails", () => {
  it("keeps setup.sql table and function completeness plus pgvector cosine alignment", () => {
    expect(EXPECTED_TABLES).toHaveLength(34);
    expectAll(
      setup,
      EXPECTED_TABLES.map((t) => `create table if not exists public.${t}`),
    );
    expect(EXPECTED_FUNCTIONS).toHaveLength(14);
    expectAll(
      setup,
      EXPECTED_FUNCTIONS.map((f) => `create or replace function public.${f}(`),
    );
    expectAll(setup, [
      "using hnsw (embedding vector_cosine_ops)",
      "coptic_documents_metadata_gin_idx",
      "coptic_documents_source_name_idx",
      "coptic_documents_doc_type_idx",
      "coptic_documents_ingestion_id_idx",
      "order by document.embedding <=> query_embedding asc",
    ]);
    expect(setup).not.toContain("coptic_documents_content_fts_idx");
  });

  it("enforces RLS and privilege boundaries on profiles, submissions, feedback, and audit tables", () => {
    expectAll(fnBody("protect_profile_role"), [
      "new.role is distinct from old.role",
      "new.email is distinct from old.email",
      "new.avatar_url is distinct from old.avatar_url",
    ]);
    expectAll(policyBody("Users can insert their own submissions"), [
      "status = 'pending'",
      "rating is null",
      "deleted_at is null",
    ]);
    expect(
      policyBody("Users can insert their own chat feedback events"),
    ).toContain("not is_admin_feedback or public.is_admin()");

    for (const [table, label] of [
      ["audience_consent_events", "audience consent events"],
      ["audience_suppressions", "audience suppressions"],
      ["provider_webhook_events", "provider webhook events"],
    ] as const) {
      expect(setup).toContain(
        `alter table public.${table} enable row level security;`,
      );
      const policy = policyBody(`Admins can read all ${label}`);
      expect(policy).toContain("for select");
      expect(policy).not.toMatch(/for\s+(insert|update|delete)/i);
      expect(setup).not.toMatch(
        new RegExp(
          `on\\s+public\\.${table}\\s+for\\s+(insert|update|delete)`,
          "i",
        ),
      );
    }

    expectAll(setup, [
      "revoke all on function public.is_admin()\n  from public, anon;",
      "revoke all on function public.handle_new_user()\n  from public, anon, authenticated;",
    ]);
    expect(setup).not.toContain(
      "grant execute on function public.is_admin() to anon",
    );

    const policyBlocks = setup.match(/create policy[\s\S]*?;/g) ?? [];
    expect(policyBlocks.length).toBeGreaterThan(50);
    for (const block of policyBlocks) {
      const stripped = block.replace(
        /\(\s*select\s+auth\.(uid|jwt|role)\(\)\s*\)/g,
        "",
      );
      expect(stripped).not.toMatch(/auth\.(uid|jwt|role)\(\)/);
    }
  });

  it("hardens mailing queue, release target, preference token, retention, and Vault worker RPCs", () => {
    const claimFn = fnBody("claim_notification_email_jobs");
    expectAll(claimFn, [
      "security invoker",
      "set search_path = ''",
      "for update of job skip locked",
    ]);
    expect(claimFn).not.toContain("security definer");
    expect(claimFn).toMatch(/coalesce\(\s*job\.lock_expires_at/);

    expectAll(fnBody("retry_notification_email_job"), [
      "if not public.is_admin()",
      "required_transactional",
      "actively suppressed",
      "insert into public.notification_email_job_audit_events",
    ]);

    const queueReleaseFn = fnBody(
      "queue_content_release_delivery_with_targets",
    );
    expectAll(queueReleaseFn, [
      "if not public.is_admin()",
      "for update",
      "when public.content_release_targets.status = 'accepted'",
    ]);
    expect(queueReleaseFn).toMatch(
      /v_release\.status = 'sending'\s+and v_release\.delivery_started_at is not null\s+and v_release\.delivery_started_at <= v_now - interval '15 minutes'/,
    );

    expectAll(fnBody("apply_audience_preferences"), [
      "pg_advisory_xact_lock",
      "Only an explicit user command may opt into",
    ]);

    for (const name of [
      "confirm_audience_opt_in_request",
      "apply_audience_preference_request",
    ]) {
      expectAll(fnBody(name), [
        "for update",
        "public.apply_audience_preferences(",
      ]);
    }

    for (const name of [
      "claim_notification_email_jobs",
      "apply_audience_preferences",
      "confirm_audience_opt_in_request",
      "apply_audience_preference_request",
      "run_mailing_retention",
    ]) {
      expect(setup, name).toMatch(
        new RegExp(
          `revoke all on function public\\.${name}\\([\\s\\S]*?\\)\\s*from public, anon, authenticated;[\\s\\S]*?grant execute on function public\\.${name}\\([\\s\\S]*?\\)\\s*to service_role;`,
        ),
      );
    }

    expect(fnBody("run_mailing_retention")).toContain(
      "p_dry_run boolean default true",
    );
    expect(setup).not.toMatch(
      /(delete\s+from|update)\s+public\.audience_(consent_events|suppressions)\b/i,
    );

    for (const name of [
      "invoke_profile_signup_alert",
      "invoke_notification_email_worker",
    ]) {
      const body = fnBody(name);
      expect(body, name).toContain("from vault.decrypted_secrets");
      expect(body, name).not.toMatch(
        /SIGNUP_ALERT_WEBHOOK_TOKEN|NOTIFICATION_WORKER_BEARER_TOKEN|SUPABASE_SERVICE_ROLE_KEY|supabase_functions\.http_request/,
      );
    }

    const workerFn = fnBody("invoke_notification_email_worker");
    expect(workerFn.indexOf("no_eligible_jobs")).toBeGreaterThan(0);
    expect(workerFn.indexOf("no_eligible_jobs")).toBeLessThan(
      workerFn.indexOf("from vault.decrypted_secrets"),
    );
    expectAll(setup, [
      "'process-notification-email-recovery'",
      "'*/30 * * * *'",
      "'prune-cron-job-run-details'",
      "'prune-expired-shenute-chat-sessions'",
      "make_interval(days => 120)",
      "chat_sessions_updated_at_idx",
    ]);
  });

  it("preserves Edge Function, Resend provider, and read-only token-page boundaries", () => {
    expectAll(read("src/features/communications/lib/server/resend.ts"), [
      "contacts.topics.update",
      "RESEND_LESSONS_TOPIC_ID",
      "RESEND_BOOKS_TOPIC_ID",
      "RESEND_GENERAL_TOPIC_ID",
    ]);

    const releaseBroadcasts = read(
      "supabase/functions/process-content-release/broadcasts.ts",
    );
    expectAll(releaseBroadcasts, [
      "segment_id:",
      "topic_id:",
      "send: false",
      "includeMarketingFooter: true",
    ]);
    expect(releaseBroadcasts).not.toContain("https://api.resend.com/emails");
    expect(
      read("supabase/functions/process-content-release/index.ts"),
    ).not.toMatch(/https:\/\/api\.resend\.com\/emails|sendResendEmail/);
    expect(read("supabase/functions/_shared/resendEmail.ts")).toContain(
      '"Idempotency-Key"',
    );

    for (const [workerPath, header, forbiddenBearer] of [
      [
        "supabase/functions/process-notification-email/index.ts",
        "x-notification-worker-token",
        "hasExpectedBearerToken(request, env.serviceRoleKey)",
      ],
      [
        "supabase/functions/profile-signup-alert/index.ts",
        "x-signup-alert-webhook-token",
        "hasExpectedBearerToken(request, env.supabaseServiceRoleKey)",
      ],
    ] as const) {
      const worker = read(workerPath);
      expectAll(worker, [header, "hasExpectedHeaderValue("]);
      expect(worker).not.toContain("https://api.resend.com/emails");
      expect(worker).not.toContain(forbiddenBearer);
    }

    const confirmPage = read(
      "src/app/(site)/[locale]/communications/confirm/page.tsx",
    );
    const preferencesPage = read(
      "src/app/(site)/[locale]/communications/preferences/page.tsx",
    );
    expect(confirmPage).toContain("getAudienceOptInRequestPreview");
    expect(confirmPage).not.toContain("confirmAudienceOptInRequest");
    for (const page of [confirmPage, preferencesPage]) {
      expectAll(page, ['dynamic = "force-dynamic"', "createNoIndexMetadata"]);
    }
  });
});
