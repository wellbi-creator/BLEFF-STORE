create table if not exists private.storefront_receipts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references private.orders(id) on delete restrict,
  token text not null unique,
  receipt_data jsonb not null,
  created_at timestamptz not null default now()
);
alter table private.storefront_receipts enable row level security;
revoke all on table private.storefront_receipts from public, anon, authenticated;

create or replace function public.create_or_get_storefront_receipt(p_order_id uuid, p_candidate_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_token text;
  v_receipt jsonb;
begin
  if p_candidate_token !~ '^[a-f0-9]{64}$' then raise exception 'receipt_token_invalid'; end if;
  select r.token, r.receipt_data into v_token, v_receipt
  from private.storefront_receipts r where r.order_id = p_order_id;
  if found then return jsonb_build_object('token', v_token, 'receipt', v_receipt); end if;

  select jsonb_build_object(
    'order_number', o.order_number,
    'game_name', coalesce(g.name, '—'),
    'product_name', oi.product_name_snapshot,
    'total_stars', o.total_stars,
    'payment_method', 'Telegram Stars',
    'transaction_id', pm.telegram_payment_charge_id,
    'paid_at', pm.paid_at,
    'status', 'ОПЛАЧЕНО'
  ) into v_receipt
  from private.orders o
  join private.order_items oi on oi.order_id = o.id
  join private.payments pm on pm.order_id = o.id and pm.status = 'paid'
  left join public.products p on p.id = oi.product_id
  left join public.games g on g.id = p.game_id
  where o.id = p_order_id and o.status in ('paid', 'processing', 'completed')
  limit 1;

  if v_receipt is null then raise exception 'paid_order_not_found'; end if;
  insert into private.storefront_receipts(order_id, token, receipt_data)
  values (p_order_id, p_candidate_token, v_receipt)
  on conflict (order_id) do nothing;
  select r.token, r.receipt_data into v_token, v_receipt
  from private.storefront_receipts r where r.order_id = p_order_id;
  return jsonb_build_object('token', v_token, 'receipt', v_receipt);
end;
$function$;

create or replace function public.get_storefront_receipt(p_token text)
returns jsonb
language sql
security definer
set search_path = ''
as $function$
  select r.receipt_data
  from private.storefront_receipts r
  where r.token = p_token
    and p_token ~ '^[a-f0-9]{64}$'
  limit 1;
$function$;

revoke all on function public.create_or_get_storefront_receipt(uuid, text) from public, anon, authenticated;
revoke all on function public.get_storefront_receipt(text) from public, anon, authenticated;
grant execute on function public.create_or_get_storefront_receipt(uuid, text) to service_role;
grant execute on function public.get_storefront_receipt(text) to service_role;
