create table if not exists private.admin_enrollment_attempts (
  telegram_user_id bigint primary key,
  window_started_at timestamptz not null default now(),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table private.admin_enrollment_attempts enable row level security;
revoke all on private.admin_enrollment_attempts from public, anon, authenticated;

create or replace function public.admin_enrollment_is_locked(p_telegram_user_id bigint)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select coalesce(
    (select locked_until > now()
     from private.admin_enrollment_attempts
     where telegram_user_id = p_telegram_user_id),
    false
  );
$$;

create or replace function public.admin_enrollment_record_failure(p_telegram_user_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.admin_enrollment_attempts (
    telegram_user_id, window_started_at, failed_attempts, locked_until, updated_at
  )
  values (p_telegram_user_id, now(), 1, null, now())
  on conflict (telegram_user_id) do update
  set
    window_started_at = case
      when private.admin_enrollment_attempts.window_started_at < now() - interval '15 minutes'
      then now()
      else private.admin_enrollment_attempts.window_started_at
    end,
    failed_attempts = case
      when private.admin_enrollment_attempts.window_started_at < now() - interval '15 minutes'
      then 1
      else private.admin_enrollment_attempts.failed_attempts + 1
    end,
    locked_until = case
      when private.admin_enrollment_attempts.window_started_at < now() - interval '15 minutes'
      then null
      when private.admin_enrollment_attempts.failed_attempts + 1 >= 5
      then now() + interval '15 minutes'
      else private.admin_enrollment_attempts.locked_until
    end,
    updated_at = now();
end;
$$;

create or replace function public.admin_enrollment_clear_failures(p_telegram_user_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.admin_enrollment_attempts
  where telegram_user_id = p_telegram_user_id;
$$;

revoke all on function public.admin_enrollment_is_locked(bigint) from public, anon, authenticated;
revoke all on function public.admin_enrollment_record_failure(bigint) from public, anon, authenticated;
revoke all on function public.admin_enrollment_clear_failures(bigint) from public, anon, authenticated;
grant execute on function public.admin_enrollment_is_locked(bigint) to service_role;
grant execute on function public.admin_enrollment_record_failure(bigint) to service_role;
grant execute on function public.admin_enrollment_clear_failures(bigint) to service_role;

create or replace function public.admin_begin_enrollment(
  p_telegram_user_id bigint,
  p_totp_secret_encrypted text
)
returns table(is_active boolean, totp_secret_encrypted text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.admin_users (telegram_user_id, is_active, totp_secret_encrypted)
  values (p_telegram_user_id, false, p_totp_secret_encrypted)
  on conflict (telegram_user_id) do update
    set totp_secret_encrypted = coalesce(
      private.admin_users.totp_secret_encrypted,
      excluded.totp_secret_encrypted
    )
    where private.admin_users.is_active = false;

  return query
    select u.is_active, u.totp_secret_encrypted
    from private.admin_users u
    where u.telegram_user_id = p_telegram_user_id
      and u.is_active = false
      and u.totp_secret_encrypted is not null;
end;
$$;

create or replace function public.admin_complete_enrollment(p_telegram_user_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
begin
  update private.admin_users
  set is_active = true, last_login_at = now()
  where telegram_user_id = p_telegram_user_id
    and is_active = false
    and totp_secret_encrypted is not null
  returning id into v_admin_id;

  if v_admin_id is null then
    return false;
  end if;

  insert into private.admin_audit_logs (admin_user_id, action, resource_type, resource_id, metadata)
  values (v_admin_id, 'admin.enrollment.completed', 'admin_user', v_admin_id::text, '{}'::jsonb);

  return true;
end;
$$;

revoke all on function public.admin_begin_enrollment(bigint, text) from public, anon, authenticated;
revoke all on function public.admin_complete_enrollment(bigint) from public, anon, authenticated;
grant execute on function public.admin_begin_enrollment(bigint, text) to service_role;
grant execute on function public.admin_complete_enrollment(bigint) to service_role;