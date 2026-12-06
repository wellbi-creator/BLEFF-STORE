create table if not exists public.game_product_categories (
 id uuid primary key default gen_random_uuid(), game_id uuid not null references public.games(id) on delete cascade,
 slug text not null, name text not null, sort_order integer not null default 0,
 status text not null default 'active' check(status in ('active','paused')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(game_id,slug), unique(game_id,name)
);
create index if not exists game_product_categories_game_sort_idx on public.game_product_categories(game_id,sort_order,name);
alter table public.game_product_categories enable row level security;
drop policy if exists "no direct client access to game product categories" on public.game_product_categories;
create policy "no direct client access to game product categories"
on public.game_product_categories for all to anon,authenticated
using (false) with check (false);
revoke all on public.game_product_categories from public,anon,authenticated;
alter table public.products add column if not exists game_product_category_id uuid references public.game_product_categories(id) on delete set null;
create index if not exists products_game_product_category_idx on public.products(game_product_category_id);
create or replace function public.validate_product_game_category()
returns trigger language plpgsql set search_path = '' as $$
declare v_game_category uuid; v_subcategory_game uuid;
begin
 if new.game_id is not null then
  select g.category_id into v_game_category from public.games g where g.id=new.game_id;
  if v_game_category is null then raise exception 'invalid_product_game'; end if;
  if new.category_id is distinct from v_game_category then raise exception 'product_game_category_mismatch'; end if;
  if new.game_product_category_id is not null then
   select c.game_id into v_subcategory_game from public.game_product_categories c where c.id=new.game_product_category_id and c.status='active';
   if v_subcategory_game is null or v_subcategory_game is distinct from new.game_id then raise exception 'product_subcategory_game_mismatch'; end if;
  end if;
 elsif new.game_product_category_id is not null then raise exception 'product_game_required';
 end if;
 return new;
end; $$;
drop trigger if exists products_validate_game_category on public.products;
create trigger products_validate_game_category before insert or update of category_id,game_id,game_product_category_id on public.products
for each row execute function public.validate_product_game_category();
insert into public.game_product_categories(game_id,slug,name,sort_order)
select g.id,v.slug,v.name,v.sort_order from public.games g join (values
('Brawl Stars','gems','Кристаллы',1),('Brawl Stars','brawl-pass','Brawl Pass',2),('Brawl Stars','brawl-pass-plus','Brawl Pass Plus',3),('Brawl Stars','pro-pass','Pro Pass',4),('Brawl Stars','store-specials','Спецпредложения магазина',5),('Brawl Stars','other-offers','Другие предложения',6),
('PUBG Mobile','uc','UC',1),('PUBG Mobile','royale-pass','Royale Pass',2),('PUBG Mobile','crates-bundles','Ящики и наборы',3),('PUBG Mobile','limited-offers','Ограниченные предложения',4),
('Free Fire','diamonds','Алмазы',1),('Free Fire','weekly-membership','Недельная подписка',2),('Free Fire','monthly-membership','Месячная подписка',3),('Free Fire','level-up-pass','Level Up Pass',4),('Free Fire','special-offers','Спецпредложения',5),
('Roblox','robux','Robux',1),('Roblox','gift-cards','Подарочные карты',2),('Roblox','premium','Roblox Premium',3),
('Standoff 2','gold','Gold',1),('Standoff 2','battle-pass','Battle Pass',2),('Standoff 2','cases-bundles','Кейсы и наборы',3),('Standoff 2','special-offers','Спецпредложения',4),
('Mobile Legends','diamonds','Diamonds',1),('Mobile Legends','weekly-diamond-pass','Weekly Diamond Pass',2),('Mobile Legends','starlight','Starlight Membership',3),('Mobile Legends','event-passes','Событийные пропуски',4),('Mobile Legends','bundles','Наборы и предложения',5),
('Clash of Clans','gems','Кристаллы',1),('Clash of Clans','gold-pass','Gold Pass',2),('Clash of Clans','event-pass','Event Pass',3),('Clash of Clans','store-specials','Спецпредложения магазина',4),
('Genshin Impact','genesis-crystals','Кристаллы Сотворения',1),('Genshin Impact','welkin-moon','Благословение полой луны',2),('Genshin Impact','gnostic-hymn','Боевой пропуск — Gnostic Hymn',3),('Genshin Impact','gnostic-chorus','Боевой пропуск — Gnostic Chorus',4),('Genshin Impact','bundles','Наборы и предложения',5),
('Telegram Premium','premium-3-months','Premium на 3 месяца',1),('Telegram Premium','premium-6-months','Premium на 6 месяцев',2),('Telegram Premium','premium-12-months','Premium на 12 месяцев',3)
) v(game_name,slug,name,sort_order) on g.name=v.game_name
on conflict(game_id,slug) do update set name=excluded.name,sort_order=excluded.sort_order,status='active',updated_at=now();