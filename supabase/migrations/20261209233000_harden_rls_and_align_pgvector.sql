-- Forward migration: Harden profile/submission/feedback RLS, enforce submission
-- lifecycle invariants, drop dead match_coptic_documents 3-arg overload, and
-- align pgvector HNSW index with cosine distance (<=>).

create or replace function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  if new.role is distinct from old.role then
    if not public.is_admin() then
      raise exception 'Security Breach: Unauthorized role change attempt';
    end if;
  end if;

  if new.email is distinct from old.email then
    raise exception 'Security Breach: Unauthorized email change attempt';
  end if;

  if new.avatar_url is distinct from old.avatar_url then
    if new.avatar_url is not null and (
      new.avatar_url !~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?/storage/v1/object/public/avatars/'
      or position('/storage/v1/object/public/avatars/' || old.id::text || '/' in new.avatar_url) = 0
      or position('..' in new.avatar_url) > 0
    ) then
      raise exception 'Security Breach: Invalid profile avatar URL';
    end if;
  end if;

  return new;
end;
$$;

drop policy if exists "Users can insert their own submissions"
  on public.submissions;

create policy "Users can insert their own submissions"
on public.submissions
for insert
to authenticated
with check (
  auth.uid() = user_id
  and status = 'pending'
  and rating is null
  and feedback_text is null
  and reviewed_at is null
  and reviewed_by is null
  and deleted_at is null
  and deleted_by is null
  and deletion_reason is null
);

drop index if exists public.submissions_submission_intent_id_uidx;

create unique index submissions_submission_intent_id_uidx
  on public.submissions (submission_intent_id)
  where submission_intent_id is not null and deleted_at is null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.submissions'::regclass
      and conname = 'submissions_review_fields_consistent_chk'
  ) then
    alter table public.submissions
      add constraint submissions_review_fields_consistent_chk check (
        (
          status = 'pending'
          and rating is null
          and feedback_text is null
          and reviewed_at is null
          and reviewed_by is null
        )
        or (
          status = 'reviewed'
          and rating between 1 and 5
          and feedback_text is not null
          and reviewed_at is not null
        )
      ) not valid;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.submissions'::regclass
      and conname = 'submissions_soft_delete_fields_consistent_chk'
  ) then
    alter table public.submissions
      add constraint submissions_soft_delete_fields_consistent_chk check (
        (
          deleted_at is null
          and deleted_by is null
          and deletion_reason is null
        )
        or (
          deleted_at is not null
          and deletion_reason is not null
        )
      ) not valid;
  end if;
end;
$$;

drop policy if exists "Users can insert their own chat feedback events"
  on public.chat_feedback_events;

create policy "Users can insert their own chat feedback events"
on public.chat_feedback_events
for insert
to authenticated
with check (
  auth.uid() = user_id
  and (not is_admin_feedback or public.is_admin())
);

-- Close any older duplicate active online distillation runs before adding the
-- partial unique index that prevents concurrent duplicate run creation.
with ranked_online_runs as (
  select
    id,
    row_number() over (order by created_at desc, id desc) as rn
  from public.distill_runs
  where status = 'running'
    and metadata ->> 'type' = 'online_distillation'
)
update public.distill_runs as run
set
  status = 'completed',
  finished_at = coalesce(run.finished_at, timezone('utc', now()))
from ranked_online_runs as ranked
where run.id = ranked.id
  and ranked.rn > 1;

create unique index if not exists distill_runs_active_online_uidx
  on public.distill_runs ((metadata ->> 'type'))
  where status = 'running' and metadata ->> 'type' = 'online_distillation';

-- Drop the unused 3-arg match_coptic_documents overload so PostgreSQL and
-- PostgREST expose a single unambiguous 4-arg RPC signature.
drop function if exists public.match_coptic_documents(
  vector(768),
  double precision,
  integer
);

drop index if exists public.coptic_documents_embedding_idx;

create index if not exists coptic_documents_embedding_idx
  on public.coptic_documents
  using hnsw (embedding vector_cosine_ops);

create or replace function public.match_coptic_documents(
  query_embedding vector(768),
  query_text text,
  match_count int default 5,
  filter_metadata jsonb default '{}'::jsonb
) returns table (
  id bigint,
  content text,
  metadata jsonb,
  similarity float,
  fts_score float
)
language plpgsql
stable
set search_path = public
as $$
begin
  return query
  select
    document.id,
    document.content,
    document.metadata,
    (1 - (document.embedding <=> query_embedding))::float as similarity,
    ts_rank_cd(
      to_tsvector('english', document.content),
      plainto_tsquery('english', coalesce(query_text, ''))
    )::float as fts_score
  from public.coptic_documents as document
  where (
      filter_metadata is null
      or (filter_metadata - 'embeddingModel') = '{}'::jsonb
      or document.metadata @> (filter_metadata - 'embeddingModel')
    )
    and (
      filter_metadata is null
      or not (filter_metadata ? 'embeddingModel')
      or nullif(btrim(document.metadata ->> 'embeddingModel'), '') is null
      or document.metadata ->> 'embeddingModel' = filter_metadata ->> 'embeddingModel'
    )
  order by document.embedding <=> query_embedding asc
  limit greatest(coalesce(match_count, 5), 1);
end;
$$;
