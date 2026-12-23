-- 1. Enforce a hard 120-day inactivity cutoff for Shenute chat_sessions
--    (cascading to chat_messages while leaving chat_feedback_events and
--    distill_* telemetry untouched) and schedule daily cleanup via pg_cron.
-- 2. Revoke public/anon RPC execution from trigger and admin SECURITY DEFINER
--    helpers (Supabase Advisor lint 0028).
-- 3. Wrap auth.uid(), auth.jwt(), and auth.role() calls inside scalar
--    (select ...) subqueries across RLS policies (Supabase Advisor lint 0003
--    auth_rls_initplan) and scope service-role policies to service_role.

create index if not exists chat_sessions_updated_at_idx
  on public.chat_sessions (updated_at);

delete from public.chat_sessions
where updated_at < pg_catalog.now() - pg_catalog.make_interval(days => 120);

do $$
begin
  if exists (
    select 1
    from cron.job
    where jobname = 'prune-expired-shenute-chat-sessions'
  ) then
    perform cron.unschedule('prune-expired-shenute-chat-sessions');
  end if;

  perform cron.schedule(
    'prune-expired-shenute-chat-sessions',
    '25 3 * * *',
    $cron$delete from public.chat_sessions where updated_at < pg_catalog.now() - pg_catalog.make_interval(days => 120);$cron$
  );
end;
$$;

-- Tighten SECURITY DEFINER helper privileges (lint 0028) and initPlan inside is_admin()
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_admin()
  from public, anon;
grant execute on function public.is_admin()
  to authenticated, service_role;

revoke all on function public.handle_new_user()
  from public, anon, authenticated;
grant execute on function public.handle_new_user()
  to service_role;

do $$
begin
  if exists (
    select 1
    from pg_roles
    where rolname = 'supabase_auth_admin'
  ) then
    grant execute on function public.handle_new_user()
      to supabase_auth_admin;
  end if;

  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;

-- Tighten RLS policies for auth_rls_initplan (lint 0003) and service_role scoping
drop policy if exists "Allow service role to manage documents"
  on public.coptic_documents;
create policy "Allow service role to manage documents"
  on public.coptic_documents
  for all
  to service_role
  using ((select auth.role()) = 'service_role')
  with check ((select auth.role()) = 'service_role');

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
on public.profiles
for select
to authenticated
using ((select auth.uid()) = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
on public.profiles
for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists "Users can read their own submissions" on public.submissions;
create policy "Users can read their own submissions"
on public.submissions
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own submissions" on public.submissions;
create policy "Users can insert their own submissions"
on public.submissions
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and status = 'pending'
  and rating is null
  and feedback_text is null
  and reviewed_at is null
  and reviewed_by is null
  and deleted_at is null
  and deleted_by is null
  and deletion_reason is null
);

drop policy if exists "Users can read their own audience contact"
  on public.audience_contacts;
create policy "Users can read their own audience contact"
on public.audience_contacts
for select
to authenticated
using (
  profile_id = (select auth.uid())
  or lower(email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
);

drop policy if exists "Users can read their own lesson progress"
  on public.lesson_progress;
create policy "Users can read their own lesson progress"
on public.lesson_progress
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own lesson progress"
  on public.lesson_progress;
create policy "Users can insert their own lesson progress"
on public.lesson_progress
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own lesson progress"
  on public.lesson_progress;
create policy "Users can update their own lesson progress"
on public.lesson_progress
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own section progress"
  on public.section_progress;
create policy "Users can read their own section progress"
on public.section_progress
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own section progress"
  on public.section_progress;
create policy "Users can insert their own section progress"
on public.section_progress
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own section progress"
  on public.section_progress;
create policy "Users can update their own section progress"
on public.section_progress
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own section progress"
  on public.section_progress;
create policy "Users can delete their own section progress"
on public.section_progress
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own lesson bookmarks"
  on public.lesson_bookmarks;
create policy "Users can read their own lesson bookmarks"
on public.lesson_bookmarks
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own lesson bookmarks"
  on public.lesson_bookmarks;
create policy "Users can insert their own lesson bookmarks"
on public.lesson_bookmarks
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own lesson bookmarks"
  on public.lesson_bookmarks;
create policy "Users can delete their own lesson bookmarks"
on public.lesson_bookmarks
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own lesson notes"
  on public.lesson_notes;
create policy "Users can read their own lesson notes"
on public.lesson_notes
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own lesson notes"
  on public.lesson_notes;
create policy "Users can insert their own lesson notes"
on public.lesson_notes
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own lesson notes"
  on public.lesson_notes;
create policy "Users can update their own lesson notes"
on public.lesson_notes
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own lesson notes"
  on public.lesson_notes;
create policy "Users can delete their own lesson notes"
on public.lesson_notes
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own entry favorites"
  on public.entry_favorites;
create policy "Users can read their own entry favorites"
on public.entry_favorites
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own entry favorites"
  on public.entry_favorites;
create policy "Users can insert their own entry favorites"
on public.entry_favorites
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own entry favorites"
  on public.entry_favorites;
create policy "Users can delete their own entry favorites"
on public.entry_favorites
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own entry reports"
  on public.entry_reports;
create policy "Users can read their own entry reports"
on public.entry_reports
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own entry reports"
  on public.entry_reports;
create policy "Users can insert their own entry reports"
on public.entry_reports
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own chat feedback events"
  on public.chat_feedback_events;
create policy "Users can insert their own chat feedback events"
on public.chat_feedback_events
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and (not is_admin_feedback or public.is_admin())
);

drop policy if exists "Users can read their own chat feedback events"
  on public.chat_feedback_events;
create policy "Users can read their own chat feedback events"
on public.chat_feedback_events
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own avatar objects" on storage.objects;
create policy "Users can read their own avatar objects"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users can upload their own avatar" on storage.objects;
create policy "Users can upload their own avatar"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users can update their own avatar" on storage.objects;
create policy "Users can update their own avatar"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users can delete their own avatar" on storage.objects;
create policy "Users can delete their own avatar"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users can read their own practice items"
  on public.practice_items;
create policy "Users can read their own practice items"
on public.practice_items
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own practice items"
  on public.practice_items;
create policy "Users can insert their own practice items"
on public.practice_items
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own practice items"
  on public.practice_items;
create policy "Users can update their own practice items"
on public.practice_items
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own practice items"
  on public.practice_items;
create policy "Users can delete their own practice items"
on public.practice_items
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own practice reviews"
  on public.practice_reviews;
create policy "Users can read their own practice reviews"
on public.practice_reviews
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own practice reviews"
  on public.practice_reviews;
create policy "Users can insert their own practice reviews"
on public.practice_reviews
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1
    from public.practice_items as practice_items
    where practice_items.id = practice_item_id
      and practice_items.user_id = (select auth.uid())
  )
);

drop policy if exists "Users can view their own chat sessions"
  on public.chat_sessions;
create policy "Users can view their own chat sessions"
on public.chat_sessions
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own chat sessions"
  on public.chat_sessions;
create policy "Users can insert their own chat sessions"
on public.chat_sessions
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own chat sessions"
  on public.chat_sessions;
create policy "Users can update their own chat sessions"
on public.chat_sessions
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own chat sessions"
  on public.chat_sessions;
create policy "Users can delete their own chat sessions"
on public.chat_sessions
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can view messages in their own sessions"
  on public.chat_messages;
create policy "Users can view messages in their own sessions"
on public.chat_messages
for select
to authenticated
using (
  exists (
    select 1
    from public.chat_sessions
    where id = chat_messages.session_id
      and user_id = (select auth.uid())
  )
);

drop policy if exists "Users can insert messages into their own sessions"
  on public.chat_messages;
create policy "Users can insert messages into their own sessions"
on public.chat_messages
for insert
to authenticated
with check (
  exists (
    select 1
    from public.chat_sessions
    where id = chat_messages.session_id
      and user_id = (select auth.uid())
  )
);

drop policy if exists "Users can update messages in their own sessions"
  on public.chat_messages;
create policy "Users can update messages in their own sessions"
on public.chat_messages
for update
to authenticated
using (
  exists (
    select 1
    from public.chat_sessions
    where id = chat_messages.session_id
      and user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.chat_sessions
    where id = chat_messages.session_id
      and user_id = (select auth.uid())
  )
);

drop policy if exists "Users can delete messages in their own sessions"
  on public.chat_messages;
create policy "Users can delete messages in their own sessions"
on public.chat_messages
for delete
to authenticated
using (
  exists (
    select 1
    from public.chat_sessions
    where id = chat_messages.session_id
      and user_id = (select auth.uid())
  )
);

drop policy if exists "Service role manages distill runs"
  on public.distill_runs;
create policy "Service role manages distill runs"
on public.distill_runs
for all
to service_role
using ((select auth.role()) = 'service_role')
with check ((select auth.role()) = 'service_role');

drop policy if exists "Service role manages distill examples"
  on public.distill_examples;
create policy "Service role manages distill examples"
on public.distill_examples
for all
to service_role
using ((select auth.role()) = 'service_role')
with check ((select auth.role()) = 'service_role');

drop policy if exists "Service role manages distill preferences"
  on public.distill_preferences;
create policy "Service role manages distill preferences"
on public.distill_preferences
for all
to service_role
using ((select auth.role()) = 'service_role')
with check ((select auth.role()) = 'service_role');

drop policy if exists "Service role manages distill eval cases"
  on public.distill_eval_cases;
create policy "Service role manages distill eval cases"
on public.distill_eval_cases
for all
to service_role
using ((select auth.role()) = 'service_role')
with check ((select auth.role()) = 'service_role');

drop policy if exists "Service role manages distill eval results"
  on public.distill_eval_results;
create policy "Service role manages distill eval results"
on public.distill_eval_results
for all
to service_role
using ((select auth.role()) = 'service_role')
with check ((select auth.role()) = 'service_role');
