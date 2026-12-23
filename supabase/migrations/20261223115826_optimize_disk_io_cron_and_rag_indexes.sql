-- Eliminate idle Disk IO write amplification and sequential RAG scans:
-- 1. Short-circuit public.invoke_notification_email_worker before touching
--    Supabase Vault or pg_net when no notification_email_jobs are claimable.
-- 2. Relax scheduled queue recovery from every 5 minutes to every 30 minutes
--    (live enqueues already wake the worker directly) and prune historical
--    cron.job_run_details rows older than 7 days on a daily schedule.
-- 3. Drop the unused GIN full-text index on public.coptic_documents and add
--    compact JSONB containment and partial expression indexes for RAG lookups
--    and source-replacement deletes.

create or replace function public.invoke_notification_email_worker(
  p_limit integer default 5
)
returns table (
  request_id bigint,
  invoked boolean,
  reason text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_url text;
  v_service_role_key text;
  v_worker_token text;
  v_limit integer;
begin
  v_limit := least(greatest(coalesce(p_limit, 5), 1), 25);

  if not exists (
    select 1
    from public.notification_email_jobs as job
    where job.status in ('queued', 'retry_scheduled')
      and job.attempt_count < job.max_attempts
      and job.next_attempt_at <= pg_catalog.now()
  ) and not exists (
    select 1
    from public.notification_email_jobs as job
    where job.status = 'processing'
      and job.attempt_count < job.max_attempts
      and coalesce(
        job.lock_expires_at,
        job.last_attempt_at + pg_catalog.make_interval(mins => 5),
        job.created_at + pg_catalog.make_interval(mins => 5)
      ) <= pg_catalog.now()
  ) then
    request_id := null;
    invoked := false;
    reason := 'no_eligible_jobs';
    return next;
    return;
  end if;

  select nullif(btrim(decrypted_secret), '')
  into v_project_url
  from vault.decrypted_secrets
  where name = 'notification_worker_project_url'
  order by updated_at desc nulls last, created_at desc
  limit 1;

  select nullif(btrim(decrypted_secret), '')
  into v_service_role_key
  from vault.decrypted_secrets
  where name = 'notification_worker_service_role_key'
  order by updated_at desc nulls last, created_at desc
  limit 1;

  select nullif(btrim(decrypted_secret), '')
  into v_worker_token
  from vault.decrypted_secrets
  where name = 'notification_worker_bearer_token'
  order by updated_at desc nulls last, created_at desc
  limit 1;

  if v_project_url is null
    or v_service_role_key is null
    or v_worker_token is null
  then
    request_id := null;
    invoked := false;
    reason := 'missing_vault_secret';
    return next;
    return;
  end if;

  v_project_url := rtrim(v_project_url, '/');

  return query
  select
    net.http_post(
      url := v_project_url || '/functions/v1/process-notification-email',
      body := jsonb_build_object('limit', v_limit),
      headers := jsonb_build_object(
        'Authorization',
        'Bearer ' || v_service_role_key,
        'Content-Type',
        'application/json',
        'X-Notification-Worker-Token',
        v_worker_token
      ),
      timeout_milliseconds := 10000
    ) as request_id,
    true as invoked,
    'invoked'::text as reason;
end;
$$;

revoke all on function public.invoke_notification_email_worker(integer)
  from public, anon, authenticated;
grant execute on function public.invoke_notification_email_worker(integer)
  to service_role;

comment on function public.invoke_notification_email_worker(integer) is
  'Short-circuits when no notification_email_jobs are claimable; otherwise invokes process-notification-email through pg_net using named Supabase Vault secrets.';

delete from cron.job_run_details
where coalesce(end_time, start_time)
  < pg_catalog.now() - pg_catalog.make_interval(days => 7);

do $$
begin
  if exists (
    select 1
    from cron.job
    where jobname = 'process-notification-email-recovery'
  ) then
    perform cron.unschedule('process-notification-email-recovery');
  end if;

  perform cron.schedule(
    'process-notification-email-recovery',
    '*/30 * * * *',
    'select public.invoke_notification_email_worker(5);'
  );

  if exists (
    select 1
    from cron.job
    where jobname = 'prune-cron-job-run-details'
  ) then
    perform cron.unschedule('prune-cron-job-run-details');
  end if;

  perform cron.schedule(
    'prune-cron-job-run-details',
    '15 3 * * *',
    $cron$delete from cron.job_run_details where coalesce(end_time, start_time) < pg_catalog.now() - pg_catalog.make_interval(days => 7);$cron$
  );
end;
$$;

drop index if exists public.coptic_documents_content_fts_idx;

create index if not exists coptic_documents_metadata_gin_idx
  on public.coptic_documents
  using gin (metadata jsonb_path_ops);

create index if not exists coptic_documents_source_name_idx
  on public.coptic_documents ((metadata ->> 'sourceName'))
  where (metadata ->> 'sourceName') is not null;

create index if not exists coptic_documents_doc_type_idx
  on public.coptic_documents ((metadata ->> 'type'))
  where (metadata ->> 'type') is not null;

create index if not exists coptic_documents_ingestion_id_idx
  on public.coptic_documents ((metadata ->> 'ingestionId'))
  where (metadata ->> 'ingestionId') is not null;
