create or replace function public.get_demo_catalog_products(p_game_name text)
returns table (
  id uuid,
  name text,
  description text,
  image_url text,
  price_stars integer,
  product_category_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.name,
    coalesce(p.description, ''),
    p.image_url,
    p.price_stars,
    pc.name
  from public.products p
  join public.games g on g.id = p.game_id
  left join public.game_product_categories pc on pc.id = p.game_product_category_id
  where g.name = p_game_name
    and p.status = 'draft'
    and p.supplier_verified = false
    and p.metadata ->> 'demo' = 'true'
    and p.metadata ->> 'non_purchasable' = 'true'
  order by pc.sort_order, p.sort_order, p.name;
$$;

revoke all on function public.get_demo_catalog_products(text) from public;
grant execute on function public.get_demo_catalog_products(text) to anon, authenticated;
