create table if not exists public.store_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  image_url text,
  target_url text,
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.store_banners enable row level security;
grant select on public.store_banners to anon, authenticated;
drop policy if exists "active store banners are public" on public.store_banners;
create policy "active store banners are public" on public.store_banners
for select to anon, authenticated using (is_active=true);

CREATE OR REPLACE FUNCTION public.admin_api_dispatch_extra(p_admin_user_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_category uuid; v_product uuid; v_result jsonb; v_status text; v_type text;
begin
  if not exists(select 1 from private.admin_users where id=p_admin_user_id and is_active=true) then raise exception 'admin_forbidden'; end if;

  if p_action='games.list' then
    select coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object('category_name',c.name) order by g.name),'[]'::jsonb)
    into v_result from public.games g join public.categories c on c.id=g.category_id;
    return v_result;
  elsif p_action='games.save' then
    v_id:=nullif(p_payload->>'id','')::uuid; v_category:=nullif(p_payload->>'category_id','')::uuid;
    v_status:=coalesce(nullif(p_payload->>'status',''),'pending_review');
    if v_category is null or length(coalesce(p_payload->>'name','')) not between 1 and 120
       or v_status not in ('pending_review','active','paused') then raise exception 'invalid_game'; end if;
    if v_id is null then
      insert into public.games(category_id,name,publisher,region_notes,status)
      values(v_category,p_payload->>'name',nullif(p_payload->>'publisher',''),nullif(p_payload->>'region_notes',''),v_status)
      returning id into v_id;
    else
      update public.games set category_id=v_category,name=p_payload->>'name',publisher=nullif(p_payload->>'publisher',''),
        region_notes=nullif(p_payload->>'region_notes',''),status=v_status,updated_at=now() where id=v_id;
      if not found then raise exception 'game_not_found'; end if;
    end if;
    insert into private.admin_audit_logs(admin_user_id,action,resource_type,resource_id,metadata)
    values(p_admin_user_id,'game.saved','game',v_id::text,jsonb_build_object('name',p_payload->>'name'));
    select to_jsonb(g) into v_result from public.games g where g.id=v_id;
    return v_result;
  elsif p_action='product_fields.list' then
    v_product:=(p_payload->>'product_id')::uuid;
    select coalesce(jsonb_agg(to_jsonb(f) order by f.sort_order,f.label),'[]'::jsonb)
    into v_result from public.product_fields f where f.product_id=v_product;
    return v_result;
  elsif p_action='product_fields.save' then
    v_id:=nullif(p_payload->>'id','')::uuid; v_product:=(p_payload->>'product_id')::uuid; v_type:=coalesce(nullif(p_payload->>'field_type',''),'text');
    if v_product is null or length(coalesce(p_payload->>'field_key','')) not between 1 and 80
       or length(coalesce(p_payload->>'label','')) not between 1 and 120
       or v_type not in ('text','number','email','select') then raise exception 'invalid_product_field'; end if;
    if v_type='select' and jsonb_typeof(coalesce(p_payload->'options','[]'::jsonb))<>'array' then raise exception 'invalid_field_options'; end if;
    if v_id is null then
      insert into public.product_fields(product_id,field_key,label,placeholder,field_type,is_required,options,sort_order)
      values(v_product,lower(p_payload->>'field_key'),p_payload->>'label',nullif(p_payload->>'placeholder',''),v_type,
        coalesce((p_payload->>'is_required')::boolean,true),coalesce(p_payload->'options','[]'::jsonb),coalesce((p_payload->>'sort_order')::integer,0))
      returning id into v_id;
    else
      update public.product_fields set product_id=v_product,field_key=lower(p_payload->>'field_key'),label=p_payload->>'label',
        placeholder=nullif(p_payload->>'placeholder',''),field_type=v_type,
        is_required=coalesce((p_payload->>'is_required')::boolean,true),options=coalesce(p_payload->'options','[]'::jsonb),
        sort_order=coalesce((p_payload->>'sort_order')::integer,0) where id=v_id;
      if not found then raise exception 'product_field_not_found'; end if;
    end if;
    insert into private.admin_audit_logs(admin_user_id,action,resource_type,resource_id,metadata)
    values(p_admin_user_id,'product_field.saved','product_field',v_id::text,jsonb_build_object('label',p_payload->>'label'));
    select to_jsonb(f) into v_result from public.product_fields f where f.id=v_id;
    return v_result;
  elsif p_action='banners.list' then
    select coalesce(jsonb_agg(to_jsonb(b) order by b.sort_order,b.created_at desc),'[]'::jsonb) into v_result from public.store_banners b;
    return v_result;
  elsif p_action='banners.save' then
    v_id:=nullif(p_payload->>'id','')::uuid;
    if length(coalesce(p_payload->>'title','')) not between 1 and 120 then raise exception 'invalid_banner'; end if;
    if v_id is null then
      insert into public.store_banners(title,subtitle,image_url,target_url,is_active,sort_order)
      values(p_payload->>'title',nullif(p_payload->>'subtitle',''),nullif(p_payload->>'image_url',''),
        nullif(p_payload->>'target_url',''),coalesce((p_payload->>'is_active')::boolean,false),coalesce((p_payload->>'sort_order')::integer,0))
      returning id into v_id;
    else
      update public.store_banners set title=p_payload->>'title',subtitle=nullif(p_payload->>'subtitle',''),
        image_url=nullif(p_payload->>'image_url',''),target_url=nullif(p_payload->>'target_url',''),
        is_active=coalesce((p_payload->>'is_active')::boolean,false),sort_order=coalesce((p_payload->>'sort_order')::integer,0),
        updated_at=now() where id=v_id;
      if not found then raise exception 'banner_not_found'; end if;
    end if;
    insert into private.admin_audit_logs(admin_user_id,action,resource_type,resource_id,metadata)
    values(p_admin_user_id,'banner.saved','store_banner',v_id::text,jsonb_build_object('title',p_payload->>'title'));
    select to_jsonb(b) into v_result from public.store_banners b where b.id=v_id;
    return v_result;
  else
    raise exception 'unsupported_admin_extra_action';
  end if;
end;
$function$


revoke all on function public.admin_api_dispatch_extra(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.admin_api_dispatch_extra(uuid,text,jsonb) to service_role;
