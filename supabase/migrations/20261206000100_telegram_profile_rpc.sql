create or replace function public.upsert_telegram_profile(
  p_telegram_user_id bigint,
  p_username text default null,
  p_first_name text default null,
  p_last_name text default null,
  p_language_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 then
    raise exception 'invalid_telegram_user_id';
  end if;

  insert into private.profiles (
    telegram_user_id, username, first_name, last_name, language_code, last_seen_at
  ) values (
    p_telegram_user_id,
    nullif(left(coalesce(p_username, ''), 64), ''),
    nullif(left(coalesce(p_first_name, ''), 128), ''),
    nullif(left(coalesce(p_last_name, ''), 128), ''),
    nullif(left(coalesce(p_language_code, ''), 16), ''),
    now()
  )
  on conflict (telegram_user_id) do update set
    username = excluded.username,
    first_name = excluded.first_name,
    last_name = excluded.last_name,
    language_code = excluded.language_code,
    last_seen_at = now(),
    updated_at = now()
  returning id into v_profile_id;

  return jsonb_build_object('profile_id', v_profile_id);
end;
$$;

revoke all on function public.upsert_telegram_profile(bigint, text, text, text, text) from public, anon, authenticated;
grant execute on function public.upsert_telegram_profile(bigint, text, text, text, text) to service_role;
