-- Adds supplier-cost-based Stars pricing.
-- Runtime schema change was applied and verified on the BLEFF STORE Supabase project.

alter table public.products
  add column if not exists supplier_cost_rub numeric(12,2);

alter table public.products
  drop constraint if exists products_supplier_cost_rub_check;
alter table public.products
  add constraint products_supplier_cost_rub_check
  check (supplier_cost_rub is null or supplier_cost_rub > 0);

insert into private.store_settings(key,value,description)
values ('star_value_rub','1.0839'::jsonb,'Расчётный эквивалент 1 Telegram Star в рублях. Обновляй вручную по фактической выплате/расходам.')
on conflict (key) do nothing;

create or replace function public.products_calculate_price_from_cost()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_markup jsonb;
  v_rate numeric;
  v_percent numeric;
begin
  if new.supplier_cost_rub is null then
    return new;
  end if;
  if new.game_id is null then
    raise exception 'game_required_for_supplier_cost';
  end if;

  select s.value into v_markup
  from private.store_settings s
  where s.key='game_markup_percent';

  select nullif(trim(both '"' from s.value::text),'')::numeric into v_rate
  from private.store_settings s
  where s.key='star_value_rub';

  v_rate := coalesce(v_rate,1.0839);
  if v_rate <= 0 then raise exception 'invalid_star_value_rub'; end if;

  v_percent := coalesce(nullif(v_markup->>new.game_id::text,'')::numeric,20);
  if v_percent < 0 or v_percent > 100 then raise exception 'invalid_game_markup'; end if;

  new.price_stars := ceil((new.supplier_cost_rub * (1 + v_percent / 100)) / v_rate)::integer;
  return new;
end;
$$;

drop trigger if exists products_calculate_price_from_cost on public.products;
create trigger products_calculate_price_from_cost
before insert or update of supplier_cost_rub, game_id
on public.products
for each row
execute function public.products_calculate_price_from_cost();

do $$
declare
  v_def text;
begin
  v_def := pg_get_functiondef('public.admin_api_dispatch(uuid,text,jsonb)'::regprocedure);
  if position('supplier_cost_rub' in v_def)=0 then
    v_def := replace(v_def,
      'v_price := (p_payload->>''price_stars'')::integer;',
      'v_price := nullif(p_payload->>''price_stars'','''')::integer;');
    v_def := replace(v_def,
      'if v_category is null or v_price is null or v_price<=0',
      'if v_category is null or (v_price is null and nullif(p_payload->>''supplier_cost_rub'','''') is null) or (v_price is not null and v_price<=0)');
    v_def := replace(v_def,
      'compare_at_stars,delivery_method,supplier_verified,region_restrictions,status,is_featured,sort_order,metadata)',
      'compare_at_stars,delivery_method,supplier_verified,region_restrictions,status,is_featured,sort_order,metadata,supplier_cost_rub)');
    v_def := replace(v_def,
      'coalesce((p_payload->>''sort_order'')::integer,0),coalesce(p_payload->''metadata'',''{}''::jsonb))',
      'coalesce((p_payload->>''sort_order'')::integer,0),coalesce(p_payload->''metadata'',''{}''::jsonb),nullif(p_payload->>''supplier_cost_rub'','''')::numeric)');
    v_def := replace(v_def,
      'metadata=coalesce(p_payload->''metadata'',''{}''::jsonb),updated_at=now()',
      'metadata=coalesce(p_payload->''metadata'',''{}''::jsonb),supplier_cost_rub=nullif(p_payload->>''supplier_cost_rub'','''')::numeric,updated_at=now()');
    execute v_def;
  end if;
end $$;

revoke all on function public.products_calculate_price_from_cost() from public, anon, authenticated;
