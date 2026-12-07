create or replace function public.get_my_storefront_orders(p_telegram_user_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb)
  from (
    select
      o.order_number,
      o.status,
      o.total_stars,
      o.created_at,
      oi.product_name_snapshot as product_name,
      oi.product_snapshot->>'game_name' as game_name,
      coalesce(oi.product_snapshot->>'description', oi.product_name_snapshot) as product_description,
      oi.product_snapshot->>'product_category_name' as product_category_name,
      oi.quantity,
      oi.unit_price_stars,
      oi.line_total_stars
    from private.orders o
    join private.profiles pr on pr.id = o.profile_id
    left join lateral (
      select *
      from private.order_items i
      where i.order_id = o.id
      order by i.id
      limit 1
    ) oi on true
    where pr.telegram_user_id = p_telegram_user_id
    order by o.created_at desc
    limit 100
  ) r;
$function$;
revoke all on function public.get_my_storefront_orders(bigint) from public, anon, authenticated;
grant execute on function public.get_my_storefront_orders(bigint) to service_role;
