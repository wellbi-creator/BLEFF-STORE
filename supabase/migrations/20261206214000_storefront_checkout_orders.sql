create or replace function public.create_storefront_order(
  p_telegram_user_id bigint,p_product_id uuid,p_customer_fields jsonb,p_invoice_payload text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_profile_id uuid; v_product record; v_order_id uuid; v_order_number text; v_fields jsonb:=coalesce(p_customer_fields,'{}'::jsonb); v_game text; v_field text; v_value text;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_product_id is null or p_invoice_payload is null or length(p_invoice_payload) not between 1 and 128 then raise exception 'invalid_order_request'; end if;
  select id into v_profile_id from private.profiles where telegram_user_id=p_telegram_user_id;
  if v_profile_id is null then raise exception 'telegram_profile_not_found'; end if;
  select p.id,p.name,p.slug,p.description,p.price_stars,p.game_id,p.game_product_category_id,g.name as game_name,pc.name as product_category_name
  into v_product from public.products p join public.games g on g.id=p.game_id left join public.game_product_categories pc on pc.id=p.game_product_category_id
  where p.id=p_product_id and p.status='active' and p.supplier_verified=true and g.status='active' for share of p;
  if not found then raise exception 'product_not_available'; end if;
  v_game:=lower(v_product.game_name);
  if v_game not in ('brawl stars','pubg mobile','free fire','roblox','standoff 2') then raise exception 'game_checkout_not_enabled'; end if;
  if v_game='brawl stars' then v_field:='player_tag'; elsif v_game='pubg mobile' then v_field:='player_id'; elsif v_game='free fire' then v_field:='player_uid'; elsif v_game='standoff 2' then v_field:='player_id'; else v_field:=null; end if;
  if v_field is not null then
    v_value:=nullif(btrim(v_fields->>v_field),'');
    if v_value is null or length(v_value)<3 or length(v_value)>40 then raise exception 'customer_field_required'; end if;
    if v_game in ('pubg mobile','free fire') and v_value !~ '^[0-9]{5,20}$' then raise exception 'customer_id_invalid'; end if;
    if v_game='brawl stars' and v_value !~ '^#?[A-Za-z0-9]{3,20}$' then raise exception 'player_tag_invalid'; end if;
  end if;
  v_order_id:=gen_random_uuid();
  v_order_number:='BLF-'||to_char(now() at time zone 'utc','YYMMDD')||'-'||upper(substr(replace(v_order_id::text,'-',''),1,8));
  insert into private.orders(id,order_number,profile_id,status,total_stars,currency,customer_fields) values(v_order_id,v_order_number,v_profile_id,'awaiting_payment',v_product.price_stars,'XTR',v_fields);
  insert into private.order_items(order_id,product_id,product_name_snapshot,product_slug_snapshot,unit_price_stars,quantity,line_total_stars,product_snapshot)
  values(v_order_id,v_product.id,v_product.name,v_product.slug,v_product.price_stars,1,v_product.price_stars,jsonb_build_object('game_name',v_product.game_name,'product_category_name',v_product.product_category_name,'description',v_product.description));
  insert into private.payments(order_id,provider,invoice_payload,amount_stars,currency,status) values(v_order_id,'telegram_stars',p_invoice_payload,v_product.price_stars,'XTR','pending');
  insert into private.order_events(order_id,actor_type,event_type,to_status,message,metadata) values(v_order_id,'customer','order_created','awaiting_payment','Заказ создан и ожидает оплаты',jsonb_build_object('game',v_product.game_name,'product_id',v_product.id));
  return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'product_name',v_product.name,'price_stars',v_product.price_stars,'game_name',v_product.game_name);
end; $$;

create or replace function public.check_storefront_precheckout(p_invoice_payload text,p_telegram_user_id bigint,p_total_amount integer,p_currency text)
returns boolean language sql security definer set search_path = '' as $$
select exists(select 1 from private.payments pm join private.orders o on o.id=pm.order_id join private.profiles pr on pr.id=o.profile_id
where pm.invoice_payload=p_invoice_payload and pm.status='pending' and o.status='awaiting_payment' and pm.amount_stars=p_total_amount and p_currency='XTR' and pr.telegram_user_id=p_telegram_user_id);
$$;

create or replace function public.record_storefront_payment(
p_invoice_payload text,p_telegram_user_id bigint,p_total_amount integer,p_currency text,p_telegram_payment_charge_id text,p_telegram_provider_charge_id text,p_raw_payment_data jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_order record;
begin
select o.id,o.order_number,o.status,o.total_stars,o.customer_fields,pr.telegram_user_id,oi.product_name_snapshot,g.name as game_name
into v_order from private.payments pm join private.orders o on o.id=pm.order_id join private.profiles pr on pr.id=o.profile_id
join private.order_items oi on oi.order_id=o.id left join public.products p on p.id=oi.product_id left join public.games g on g.id=p.game_id
where pm.invoice_payload=p_invoice_payload for update of pm,o;
if not found then raise exception 'payment_not_found'; end if;
if v_order.telegram_user_id<>p_telegram_user_id or v_order.total_stars<>p_total_amount or p_currency<>'XTR' then raise exception 'payment_mismatch'; end if;
if v_order.status in ('paid','processing','completed') then return jsonb_build_object('already_paid',true,'order_id',v_order.id,'order_number',v_order.order_number); end if;
if v_order.status<>'awaiting_payment' then raise exception 'order_not_payable'; end if;
update private.payments set status='paid',telegram_payment_charge_id=p_telegram_payment_charge_id,telegram_provider_charge_id=nullif(p_telegram_provider_charge_id,''),raw_payment_data=coalesce(p_raw_payment_data,'{}'::jsonb),paid_at=now()
where invoice_payload=p_invoice_payload and status='pending';
if not found then raise exception 'payment_already_processed'; end if;
update private.orders set status='paid',paid_at=now(),updated_at=now() where id=v_order.id;
insert into private.order_events(order_id,actor_type,event_type,from_status,to_status,message,metadata)
values(v_order.id,'system','payment_received','awaiting_payment','paid','Оплата Telegram Stars получена',jsonb_build_object('telegram_payment_charge_id',p_telegram_payment_charge_id));
return jsonb_build_object('already_paid',false,'order_id',v_order.id,'order_number',v_order.order_number,'product_name',v_order.product_name_snapshot,'game_name',v_order.game_name,'customer_fields',v_order.customer_fields,'total_stars',v_order.total_stars,'telegram_user_id',v_order.telegram_user_id);
end; $$;

create or replace function public.get_order_completion_notice(p_order_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
select jsonb_build_object('telegram_user_id',pr.telegram_user_id,'product_name',oi.product_name_snapshot,'order_number',o.order_number)
from private.orders o join private.profiles pr on pr.id=o.profile_id join private.order_items oi on oi.order_id=o.id
where o.id=p_order_id and o.status='completed' limit 1;
$$;

revoke all on function public.create_storefront_order(bigint,uuid,jsonb,text) from public,anon,authenticated;
revoke all on function public.check_storefront_precheckout(text,bigint,integer,text) from public,anon,authenticated;
revoke all on function public.record_storefront_payment(text,bigint,integer,text,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.get_order_completion_notice(uuid) from public,anon,authenticated;
grant execute on function public.create_storefront_order(bigint,uuid,jsonb,text) to service_role;
grant execute on function public.check_storefront_precheckout(text,bigint,integer,text) to service_role;
grant execute on function public.record_storefront_payment(text,bigint,integer,text,text,text,jsonb) to service_role;
grant execute on function public.get_order_completion_notice(uuid) to service_role;
