create table if not exists private.admin_enrollment_state (
  singleton boolean primary key default true check (singleton = true),
  telegram_user_id bigint not null,
  consumed_at timestamptz not null default now(),
  expires_at timestamptz not null,
  completed_at timestamptz
);
alter table private.admin_enrollment_state enable row level security;
revoke all on private.admin_enrollment_state from public, anon, authenticated;

create or replace function public.admin_start_enrollment(p_telegram_user_id bigint, p_totp_secret_encrypted text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_claimed boolean := false; v_admin_id uuid;
begin
  if p_telegram_user_id <= 0 or p_totp_secret_encrypted is null or length(p_totp_secret_encrypted) < 20 then return false; end if;
  perform pg_advisory_xact_lock(7261042026);
  if exists (select 1 from private.admin_users where is_active = true) then return false; end if;
  if exists (select 1 from private.admin_users where telegram_user_id = p_telegram_user_id and totp_secret_encrypted is not null) then return false; end if;
  insert into private.admin_enrollment_state(singleton, telegram_user_id, consumed_at, expires_at, completed_at)
  values (true, p_telegram_user_id, now(), now() + interval '20 minutes', null)
  on conflict (singleton) do nothing returning true into v_claimed;
  if coalesce(v_claimed, false) = false then return false; end if;
  insert into private.admin_users(telegram_user_id, is_active, totp_secret_encrypted)
  values (p_telegram_user_id, false, p_totp_secret_encrypted)
  on conflict (telegram_user_id) do update set totp_secret_encrypted = excluded.totp_secret_encrypted
  where private.admin_users.is_active = false and private.admin_users.totp_secret_encrypted is null
  returning id into v_admin_id;
  if v_admin_id is null then raise exception 'admin_enrollment_owner_conflict'; end if;
  return true;
end;
$$;

create or replace function public.admin_complete_enrollment(p_telegram_user_id bigint)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_admin_id uuid;
begin
  perform pg_advisory_xact_lock(7261042026);
  if not exists (select 1 from private.admin_enrollment_state where singleton = true
    and telegram_user_id = p_telegram_user_id and completed_at is null and expires_at > now()) then return false; end if;
  update private.admin_users set is_active = true, last_login_at = now()
  where telegram_user_id = p_telegram_user_id and is_active = false and totp_secret_encrypted is not null
  returning id into v_admin_id;
  if v_admin_id is null then return false; end if;
  update private.admin_enrollment_state set completed_at = now()
  where singleton = true and telegram_user_id = p_telegram_user_id;
  insert into private.admin_audit_logs(admin_user_id, action, resource_type, resource_id, metadata)
  values (v_admin_id, 'admin.enrollment.completed', 'admin_user', v_admin_id::text, '{}'::jsonb);
  return true;
end;
$$;

revoke all on function public.admin_start_enrollment(bigint, text) from public, anon, authenticated;
revoke all on function public.admin_complete_enrollment(bigint) from public, anon, authenticated;
grant execute on function public.admin_start_enrollment(bigint, text) to service_role;
grant execute on function public.admin_complete_enrollment(bigint) to service_role;