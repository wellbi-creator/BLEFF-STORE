-- Additive, read-only. Same purchasability rules as create_storefront_order.
create or replace function public.get_store_products(p_game_name text)
returns table (id uuid, name text, description text, image_url text, price_stars integer, product_category_name text, game_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, coalesce(p.description, ''), p.image_url, p.price_stars, pc.name, g.name
  from public.products p
  join public.games g on g.id = p.game_id
  left join public.game_product_categories pc on pc.id = p.game_product_category_id
  where g.name = p_game_name and g.status = 'active' and p.status = 'active' and p.supplier_verified = true
    and coalesce((p.metadata->>'non_purchasable')::boolean, false) = false
    and coalesce((p.metadata->>'demo')::boolean, false) = false
  order by pc.sort_order, p.sort_order, p.name;
$$;
revoke all on function public.get_store_products(text) from public;
grant execute on function public.get_store_products(text) to anon, authenticated;

create or replace function public.get_my_storefront_orders(p_telegram_user_id bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb) from (
    select o.order_number, o.status, o.total_stars, o.created_at,
           oi.product_name_snapshot as product_name, oi.product_snapshot->>'game_name' as game_name
    from private.orders o
    join private.profiles pr on pr.id = o.profile_id
    left join lateral (select * from private.order_items i where i.order_id = o.id limit 1) oi on true
    where pr.telegram_user_id = p_telegram_user_id
    order by o.created_at desc limit 100
  ) r;
$$;
revoke all on function public.get_my_storefront_orders(bigint) from public, anon, authenticated;
grant execute on function public.get_my_storefront_orders(bigint) to service_role;
