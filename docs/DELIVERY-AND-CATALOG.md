# Catalog and manual fulfillment

## Category rollout

The storefront has nine planned categories. A category is not automatically sellable merely because it appears in the UI. The owner must verify the supply route, regional restrictions, recipient data requirements, expected delivery time, support process, and proof-of-delivery procedure before enabling products.

Initial categories:

1. Brawl Stars — Gems and eligible offers
2. PUBG Mobile — UC and bundles
3. Free Fire — Diamonds and membership
4. Roblox — Robux and eligible gift products
5. Standoff 2 — Gold
6. Mobile Legends — Diamonds and passes
7. Clash of Clans — Gems and Gold Pass
8. Genshin Impact — Genesis Crystals
9. Telegram Premium — official subscription gifting flow

## Product lifecycle

- Draft: being configured; never visible for purchase.
- Pending review: awaiting supply and regional checks.
- Active: verified and purchasable.
- Paused: temporarily hidden from checkout; historical orders remain readable.
- Archived: no longer offered; historical order snapshots remain intact.

Prices, product availability, and required player fields are authoritative only when returned by the backend. The Mini App must never calculate or submit a trusted price.

## Manual order workflow

1. Create a pending order using a server-side product and price snapshot.
2. Create a Telegram Stars invoice in XTR.
3. Validate the pre-checkout query against the stored order.
4. Mark the order paid only after a verified successful-payment update.
5. Notify the owner and place the order into manual processing.
6. Record each status change with actor, timestamp, and an audit event.
7. Mark completed only after delivery evidence has been checked.

Never ask customers to provide passwords, one-time codes, recovery phrases, or account access.
