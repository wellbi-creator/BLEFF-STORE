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
  values (p_telegram_user_id, false, nullif(p_totp_secret_encrypted, ''))
  on conflict (telegram_user_id) do update
    set totp_secret_encrypted = coalesce(
      private.admin_users.totp_secret_encrypted,
      nullif(excluded.totp_secret_encrypted, '')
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