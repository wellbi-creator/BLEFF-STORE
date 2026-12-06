CREATE OR REPLACE FUNCTION public.create_storefront_order(p_telegram_user_id bigint, p_product_id uuid, p_customer_fields jsonb, p_invoice_payload text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_profile_id uuid;
  v_product record;
  v_order_id uuid;
  v_order_number text;
  v_fields jsonb := coalesce(p_customer_fields, '{}'::jsonb);
  v_game text;
  v_field text;
  v_value text;
  v_zone text;
  v_server text;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
     or p_product_id is null
     or p_invoice_payload is null
     or length(p_invoice_payload) not between 1 and 128 then
    raise exception 'invalid_order_request';
  end if;

  select id into v_profile_id
  from private.profiles
  where telegram_user_id = p_telegram_user_id;

  if v_profile_id is null then
    raise exception 'telegram_profile_not_found';
  end if;

  select p.id, p.name, p.slug, p.description, p.price_stars, p.game_id,
         p.game_product_category_id, g.name as game_name,
         pc.name as product_category_name
  into v_product
  from public.products p
  join public.games g on g.id = p.game_id
  left join public.game_product_categories pc on pc.id = p.game_product_category_id
  where p.id = p_product_id
    and p.status = 'active'
    and p.supplier_verified = true
    and coalesce((p.metadata->>'non_purchasable')::boolean,false)=false
    and coalesce((p.metadata->>'demo')::boolean,false)=false
    and g.status = 'active'
  for share of p;

  if not found then
    raise exception 'product_not_available';
  end if;

  v_game := lower(v_product.game_name);

  if v_game not in (
    'brawl stars', 'clash of clans', 'pubg mobile',
    'free fire', 'roblox', 'standoff 2', 'mobile legends',
    'genshin impact', 'telegram premium'
  ) then
    raise exception 'game_checkout_not_enabled';
  end if;

  if v_game in ('brawl stars', 'clash of clans') then
    v_field := 'supercell_id_email';
  elsif v_game = 'pubg mobile' then
    v_field := 'player_id';
  elsif v_game = 'free fire' then
    v_field := 'player_uid';
  elsif v_game = 'standoff 2' then
    v_field := 'player_id';
  elsif v_game = 'genshin impact' then
    v_field := 'player_uid';
  elsif v_game = 'telegram premium' then
    v_field := 'telegram_username';
  else
    v_field := null;
  end if;

  if v_game = 'mobile legends' then
    v_value := nullif(btrim(v_fields->>'user_id'), '');
    v_zone := nullif(btrim(v_fields->>'zone_id'), '');
    if v_value is null or v_zone is null then
      raise exception 'customer_field_required';
    end if;
    if v_value !~ '^[0-9]{5,15}$' or v_zone !~ '^[0-9]{1,6}$' then
      raise exception 'customer_id_invalid';
    end if;
  elsif v_field is not null then
    v_value := nullif(btrim(v_fields->>v_field), '');
    if v_value is null then
      raise exception 'customer_field_required';
    end if;
    if v_game in ('brawl stars', 'clash of clans')
       and v_value !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
      raise exception 'supercell_id_invalid';
    end if;
    if length(v_value) < 3 or length(v_value) > 254 then
      raise exception 'customer_field_required';
    end if;
    if v_game in ('pubg mobile', 'free fire')
       and v_value !~ '^[0-9]{5,20}$' then
      raise exception 'customer_id_invalid';
    end if;
    if v_game = 'telegram premium'
       and v_value !~ '^[A-Za-z][A-Za-z0-9_]{4,31}$' then
      raise exception 'telegram_username_invalid';
    end if;
    if v_game = 'genshin impact' then
      if v_value !~ '^[0-9]{9}$' then
        raise exception 'customer_id_invalid';
      end if;
      v_server := nullif(btrim(v_fields->>'server'), '');
      if v_server is null or v_server not in ('TW, HK, MO', 'America', 'Asia', 'Europe') then
        raise exception 'customer_server_invalid';
      end if;
    end if;
  end if;

  v_order_id := gen_random_uuid();
  v_order_number := 'BLF-' || to_char(now() at time zone 'utc', 'YYMMDD')
                    || '-' || upper(substr(replace(v_order_id::text, '-', ''), 1, 8));

  insert into private.orders(
    id, order_number, profile_id, status, total_stars, currency, customer_fields
  ) values (
    v_order_id, v_order_number, v_profile_id, 'awaiting_payment',
    v_product.price_stars, 'XTR', v_fields
  );

  insert into private.order_items(
    order_id, product_id, product_name_snapshot, product_slug_snapshot,
    unit_price_stars, quantity, line_total_stars, product_snapshot
  ) values (
    v_order_id, v_product.id, v_product.name, v_product.slug,
    v_product.price_stars, 1, v_product.price_stars,
    jsonb_build_object(
      'game_name', v_product.game_name,
      'product_category_name', v_product.product_category_name,
      'description', v_product.description
    )
  );

  insert into private.payments(
    order_id, provider, invoice_payload, amount_stars, currency, status
  ) values (
    v_order_id, 'telegram_stars', p_invoice_payload,
    v_product.price_stars, 'XTR', 'pending'
  );

  insert into private.order_events(
    order_id, actor_type, event_type, to_status, message, metadata
  ) values (
    v_order_id, 'customer', 'order_created', 'awaiting_payment',
    'Заказ создан и ожидает оплаты',
    jsonb_build_object('game', v_product.game_name, 'product_id', v_product.id)
  );

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'product_name', v_product.name,
    'price_stars', v_product.price_stars,
    'game_name', v_product.game_name
  );
end;
$function$
;
