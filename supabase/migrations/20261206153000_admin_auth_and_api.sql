create unique index if not exists admin_sessions_refresh_token_hash_uidx on private.admin_sessions(refresh_token_hash);

CREATE OR REPLACE FUNCTION public.admin_api_dispatch(p_admin_user_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
  v_status text;
  v_result jsonb;
  v_count integer;
  v_price integer;
  v_category uuid;
  v_name text;
begin
  if not exists(select 1 from private.admin_users where id=p_admin_user_id and is_active=true) then
    raise exception 'admin_forbidden';
  end if;

  if p_action='dashboard.summary' then
    select jsonb_build_object(
      'orders_total',(select count(*) from private.orders),
      'orders_waiting',(select count(*) from private.orders where status='awaiting_payment'),
      'orders_processing',(select count(*) from private.orders where status in ('paid','processing')),
      'orders_completed',(select count(*) from private.orders where status='completed'),
      'products_active',(select count(*) from public.products where status='active'),
      'revenue_stars',(select coalesce(sum(total_stars),0) from private.orders where status in ('paid','processing','completed','refunded') and paid_at >= date_trunc('month',now()))
    ) into v_result;
    return v_result;
  elsif p_action='categories.list' then
    select coalesce(jsonb_agg(to_jsonb(c) order by c.sort_order,c.name),'[]'::jsonb)
    into v_result from public.categories c;
    return v_result;
  elsif p_action='categories.save' then
    v_id := nullif(p_payload->>'id','')::uuid;
    if length(coalesce(p_payload->>'name','')) not between 1 and 100
       or length(coalesce(p_payload->>'slug','')) not between 1 and 120 then
      raise exception 'invalid_category';
    end if;
    if v_id is null then
      insert into public.categories(slug,name,description,icon,image_url,sort_order,status)
      values(lower(p_payload->>'slug'),p_payload->>'name',nullif(p_payload->>'description',''),
        nullif(p_payload->>'icon',''),nullif(p_payload->>'image_url',''),
        coalesce((p_payload->>'sort_order')::integer,0),
        coalesce(nullif(p_payload->>'status',''),'pending_review'))
      returning id into v_id;
    else
      update public.categories set slug=lower(p_payload->>'slug'),name=p_payload->>'name',
        description=nullif(p_payload->>'description',''),icon=nullif(p_payload->>'icon',''),
        image_url=nullif(p_payload->>'image_url',''),sort_order=coalesce((p_payload->>'sort_order')::integer,0),
        status=coalesce(nullif(p_payload->>'status',''),'pending_review'),updated_at=now()
      where id=v_id;
      if not found then raise exception 'category_not_found'; end if;
    end if;
    insert into private.admin_audit_logs(admin_user_id,action,resource_type,resource_id,metadata)
    values(p_admin_user_id,'category.saved','category',v_id::text,jsonb_build_object('name',p_payload->>'name'));
    select to_jsonb(c) into v_result from public.categories c where c.id=v_id;
    return v_result;
  elsif p_action='products.list' then
    select coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('category_name',c.name,'game_name',g.name)
      order by p.sort_order,p.name),'[]'::jsonb)
    into v_result from public.products p
    left join public.categories c on c.id=p.category_id
    left join public.games g on g.id=p.game_id;
    return v_result;
  elsif p_action='products.save' then
    v_id := nullif(p_payload->>'id','')::uuid;
    v_category := nullif(p_payload->>'category_id','')::uuid;
    v_price := (p_payload->>'price_stars')::integer;
    if v_category is null or v_price is null or v_price<=0
       or length(coalesce(p_payload->>'name','')) not between 1 and 140
       or length(coalesce(p_payload->>'slug','')) not between 1 and 160 then
      raise exception 'invalid_product';
    end if;
    if coalesce(p_payload->>'status','draft')='active'
       and coalesce((p_payload->>'supplier_verified')::boolean,false)=false then
      raise exception 'supplier_verification_required';
    end if;
    if v_id is null then
      insert into public.products(category_id,game_id,slug,name,description,image_url,price_stars,
        compare_at_stars,delivery_method,supplier_verified,region_restrictions,status,is_featured,sort_order,metadata)
      values(v_category,nullif(p_payload->>'game_id','')::uuid,lower(p_payload->>'slug'),p_payload->>'name',
        nullif(p_payload->>'description',''),nullif(p_payload->>'image_url',''),v_price,
        nullif(p_payload->>'compare_at_stars','')::integer,coalesce(nullif(p_payload->>'delivery_method',''),'manual'),
        coalesce((p_payload->>'supplier_verified')::boolean,false),nullif(p_payload->>'region_restrictions',''),
        coalesce(nullif(p_payload->>'status',''),'draft'),coalesce((p_payload->>'is_featured')::boolean,false),
        coalesce((p_payload->>'sort_order')::integer,0),coalesce(p_payload->'metadata','{}'::jsonb))
      returning id into v_id;
    else
      update public.products set category_id=v_category,game_id=nullif(p_payload->>'game_id','')::uuid,
        slug=lower(p_payload->>'slug'),name=p_payload->>'name',description=nullif(p_payload->>'description',''),
        image_url=nullif(p_payload->>'image_url',''),price_stars=v_price,
        compare_at_stars=nullif(p_payload->>'compare_at_stars','')::integer,
        delivery_method=coalesce(nullif(p_payload->>'delivery_method',''),'manual'),
        supplier_verified=coalesce((p_payload->>'supplier_verified')::boolean,false),
        region_restrictions=nullif(p_payload->>'region_restrictions',''),
        status=coalesce(nullif(p_payload->>'status',''),'draft'),
        is_featured=coalesce((p_payload->>'is_featured')::boolean,false),
        sort_order=coalesce((p_payload->>'sort_order')::integer,0),
        metadata=coalesce(p_payload->'metadata','{}'::jsonb),updated_at=now()
      where id=v_id;
      if not found then raise exception 'product_not_found'; end if;
    end if;
    insert into private.admin_audit_logs(admin_user_id,action,resource_type,resource_id,metadata)
    values(p_admin_user_id,'product.saved','product',v_id::text,jsonb_build_object('name',p_payload->>'name'));
    select to_jsonb(p) into v_result from public.products p where p.id=v_id;
    return v_result;
  elsif p_action='products.status' then
    v_id := (p_payload->>'id')::uuid;
    v_status := p_payload->>'status';
    if v_status not in ('draft','active','paused','archived') then raise exception 'invalid_product_status'; end if;
    update public.products set status=v_status,updated_at=now()
    where id=v_id and (v_status<>'active' or supplier_verified=true);
    if not found then raise exception 'product_missing_or_supplier_unverified'; end if;
    insert into private.admin_audit_logs(admin_user_id,action,resource_type,resource_id,metadata)
    values(p_admin_user_id,'product.status_changed','product',v_id::text,jsonb_build_object('status',v_status));
    return jsonb_build_object('updated',true);
  elsif p_action='orders.list' then
    select coalesce(jsonb_agg(
      to_jsonb(o)||jsonb_build_object(
        'items',(select coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) from private.order_items i where i.order_id=o.id),
        'payment',(select jsonb_build_object('id',pm.id,'status',pm.status,'amount_stars',pm.amount_stars,'currency',pm.currency,'paid_at',pm.paid_at,'refunded_at',pm.refunded_at) from private.payments pm where pm.order_id=o.id order by pm.created_at desc limit 1)
      ) order by o.created_at desc),'[]'::jsonb)
    into v_result from (select * from private.orders order by created_at desc limit 100) o;
    return v_result;
  elsif p_action='orders.status' then
    v_id := (p_payload->>'id')::uuid;
    v_status := p_payload->>'status';
    if v_status not in ('processing','completed','cancelled','failed') then raise exception 'invalid_order_status'; end if;
    select status into v_name from private.orders where id=v_id;
    update private.orders set status=v_status,updated_at=now(),
      completed_at=case when v_status='completed' then now() else completed_at end,
      cancelled_at=case when v_status='cancelled' then now() else cancelled_at end
    where id=v_id and (
      (status='paid' and v_status in ('processing','completed','cancelled','refunded','failed')) or
      (status='processing' and v_status in ('completed','cancelled','refunded','failed')) or
      (status='awaiting_payment' and v_status in ('cancelled','failed'))
    );
    if not found then raise exception 'invalid_order_transition'; end if;
    insert into private.order_events(order_id,actor_type,actor_id,event_type,from_status,to_status,metadata)
    values(v_id,'admin',p_admin_user_id::text,'status_changed',v_name,v_status,jsonb_build_object('status',v_status));
    insert into private.admin_audit_logs(admin_user_id,action,resource_type,resource_id,metadata)
    values(p_admin_user_id,'order.status_changed','order',v_id::text,jsonb_build_object('status',v_status));
    return jsonb_build_object('updated',true);
  elsif p_action='promos.list' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into v_result
    from private.promocodes x;
    return v_result;
  elsif p_action='promos.save' then
    v_id := nullif(p_payload->>'id','')::uuid;
    if length(coalesce(p_payload->>'code','')) not between 3 and 40
       or (p_payload->>'discount_type') not in ('percent','fixed_stars')
       or coalesce((p_payload->>'discount_value')::integer,0)<=0 then raise exception 'invalid_promo'; end if;
    if v_id is null then
      insert into private.promocodes(code,discount_type,discount_value,max_uses,starts_at,expires_at,is_active)
      values(upper(p_payload->>'code'),p_payload->>'discount_type',(p_payload->>'discount_value')::integer,
        nullif(p_payload->>'max_uses','')::integer,nullif(p_payload->>'starts_at','')::timestamptz,
        nullif(p_payload->>'expires_at','')::timestamptz,coalesce((p_payload->>'is_active')::boolean,false))
      returning id into v_id;
    else
      update private.promocodes set code=upper(p_payload->>'code'),discount_type=p_payload->>'discount_type',
        discount_value=(p_payload->>'discount_value')::integer,max_uses=nullif(p_payload->>'max_uses','')::integer,
        starts_at=nullif(p_payload->>'starts_at','')::timestamptz,expires_at=nullif(p_payload->>'expires_at','')::timestamptz,
        is_active=coalesce((p_payload->>'is_active')::boolean,false),updated_at=now() where id=v_id;
      if not found then raise exception 'promo_not_found'; end if;
    end if;
    insert into private.admin_audit_logs(admin_user_id,action,resource_type,resource_id,metadata)
    values(p_admin_user_id,'promo.saved','promocode',v_id::text,jsonb_build_object('code',upper(p_payload->>'code')));
    select to_jsonb(x) into v_result from private.promocodes x where x.id=v_id;
    return v_result;
  elsif p_action='settings.list' then
    select coalesce(jsonb_agg(to_jsonb(s) order by s.key),'[]'::jsonb) into v_result
    from private.store_settings s;
    return v_result;
  elsif p_action='settings.save' then
    if length(coalesce(p_payload->>'key','')) not between 1 and 100 then raise exception 'invalid_setting_key'; end if;
    insert into private.store_settings(key,value,description)
    values(p_payload->>'key',coalesce(p_payload->'value','null'::jsonb),nullif(p_payload->>'description',''))
    on conflict(key) do update set value=excluded.value,description=excluded.description,updated_at=now();
    insert into private.admin_audit_logs(admin_user_id,action,resource_type,resource_id,metadata)
    values(p_admin_user_id,'setting.saved','store_setting',p_payload->>'key','{}'::jsonb);
    return jsonb_build_object('saved',true);
  elsif p_action='support.list' then
    select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc),'[]'::jsonb) into v_result
    from private.support_tickets t;
    return v_result;
  elsif p_action='support.status' then
    v_id := (p_payload->>'id')::uuid;
    v_status := p_payload->>'status';
    if v_status not in ('open','in_progress','answered','closed') then raise exception 'invalid_ticket_status'; end if;
    update private.support_tickets set status=v_status,updated_at=now() where id=v_id;
    if not found then raise exception 'ticket_not_found'; end if;
    insert into private.admin_audit_logs(admin_user_id,action,resource_type,resource_id,metadata)
    values(p_admin_user_id,'support.status_changed','support_ticket',v_id::text,jsonb_build_object('status',v_status));
    return jsonb_build_object('updated',true);
  elsif p_action='audit.list' then
    select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]'::jsonb) into v_result
    from (select * from private.admin_audit_logs order by created_at desc limit 100) a;
    return v_result;
  else
    raise exception 'unsupported_admin_action';
  end if;
end;
$function$


CREATE OR REPLACE FUNCTION public.admin_auth_check_session(p_session_id uuid, p_admin_user_id uuid, p_access_token_jti text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_changed integer;
begin
  update private.admin_sessions s
  set last_used_at=now()
  where s.id=p_session_id
    and s.admin_user_id=p_admin_user_id
    and s.access_token_jti=p_access_token_jti
    and s.revoked_at is null
    and s.expires_at > now()
    and exists(select 1 from private.admin_users u where u.id=s.admin_user_id and u.is_active=true);
  get diagnostics v_changed = row_count;
  return v_changed > 0;
end;
$function$


CREATE OR REPLACE FUNCTION public.admin_auth_create_session(p_admin_user_id uuid, p_refresh_token_hash text, p_access_token_jti text, p_expires_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_session_id uuid;
begin
  if not exists (select 1 from private.admin_users where id=p_admin_user_id and is_active=true) then
    raise exception 'admin_inactive';
  end if;
  insert into private.admin_sessions(admin_user_id, refresh_token_hash, access_token_jti, expires_at)
  values (p_admin_user_id, p_refresh_token_hash, p_access_token_jti, p_expires_at)
  returning id into v_session_id;
  update private.admin_users set last_login_at=now() where id=p_admin_user_id;
  insert into private.admin_audit_logs(admin_user_id, action, resource_type, resource_id, metadata)
  values (p_admin_user_id, 'admin.session.created', 'admin_session', v_session_id::text, '{}'::jsonb);
  return v_session_id;
end;
$function$


CREATE OR REPLACE FUNCTION public.admin_auth_get_owner(p_telegram_user_id bigint)
 RETURNS TABLE(admin_id uuid, is_active boolean, totp_secret_encrypted text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select u.id, u.is_active, u.totp_secret_encrypted
  from private.admin_users u
  where u.telegram_user_id = p_telegram_user_id
  limit 1
$function$


CREATE OR REPLACE FUNCTION public.admin_auth_revoke_all(p_admin_user_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_changed integer;
begin
  update private.admin_sessions set revoked_at=now()
  where admin_user_id=p_admin_user_id and revoked_at is null;
  get diagnostics v_changed = row_count;
  insert into private.admin_audit_logs(admin_user_id, action, resource_type, resource_id, metadata)
  values (p_admin_user_id, 'admin.sessions.revoked_all', 'admin_user', p_admin_user_id::text,
    jsonb_build_object('count', v_changed));
  return v_changed;
end;
$function$


CREATE OR REPLACE FUNCTION public.admin_auth_revoke_session(p_session_id uuid, p_admin_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_changed integer;
begin
  update private.admin_sessions set revoked_at=now()
  where id=p_session_id and admin_user_id=p_admin_user_id and revoked_at is null;
  get diagnostics v_changed = row_count;
  if v_changed > 0 then
    insert into private.admin_audit_logs(admin_user_id, action, resource_type, resource_id, metadata)
    values (p_admin_user_id, 'admin.session.revoked', 'admin_session', p_session_id::text, '{}'::jsonb);
  end if;
  return v_changed > 0;
end;
$function$


CREATE OR REPLACE FUNCTION public.admin_auth_rotate_session(p_old_refresh_token_hash text, p_new_refresh_token_hash text, p_new_access_token_jti text, p_expires_at timestamp with time zone)
 RETURNS TABLE(admin_user_id uuid, session_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return query
  update private.admin_sessions s
  set refresh_token_hash=p_new_refresh_token_hash,
      access_token_jti=p_new_access_token_jti,
      expires_at=p_expires_at,
      last_used_at=now()
  where s.refresh_token_hash=p_old_refresh_token_hash
    and s.revoked_at is null
    and s.expires_at > now()
    and exists(select 1 from private.admin_users u where u.id=s.admin_user_id and u.is_active=true)
  returning s.admin_user_id, s.id;
end;
$function$



revoke all on function public.admin_auth_get_owner(bigint) from public,anon,authenticated;
revoke all on function public.admin_auth_create_session(uuid,text,text,timestamptz) from public,anon,authenticated;
revoke all on function public.admin_auth_rotate_session(text,text,text,timestamptz) from public,anon,authenticated;
revoke all on function public.admin_auth_check_session(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.admin_auth_revoke_session(uuid,uuid) from public,anon,authenticated;
revoke all on function public.admin_auth_revoke_all(uuid) from public,anon,authenticated;
revoke all on function public.admin_api_dispatch(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.admin_auth_get_owner(bigint) to service_role;
grant execute on function public.admin_auth_create_session(uuid,text,text,timestamptz) to service_role;
grant execute on function public.admin_auth_rotate_session(text,text,text,timestamptz) to service_role;
grant execute on function public.admin_auth_check_session(uuid,uuid,text) to service_role;
grant execute on function public.admin_auth_revoke_session(uuid,uuid) to service_role;
grant execute on function public.admin_auth_revoke_all(uuid) to service_role;
grant execute on function public.admin_api_dispatch(uuid,text,jsonb) to service_role;