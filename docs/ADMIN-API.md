# BLEFF STORE — Scriptable Admin

The only management UI is Scriptable on the owner's iPhone. The Telegram Mini App remains customer-only. There is no web admin dashboard.

## Components
- scriptable/BLEFF-STORE-ADMIN.js: owner console UI. Stores only access/refresh tokens in Scriptable Keychain.
- admin-auth: TOTP login, 10-minute signed access JWT, 30-day rotating refresh token, logout and session validation.
- admin-api: validates signed JWT and checks the live database session on every request.
- admin_api_dispatch / admin_api_dispatch_extra: server-side allowlisted actions for dashboard, categories, games, products, checkout fields, banners, orders, promotions, settings, support and audit log.

## Required Supabase Edge Function secrets
- ADMIN_TELEGRAM_ID: owner's Telegram numeric ID, server-side only.
- ADMIN_TOTP_ENCRYPTION_KEY: Base64-encoded 32-byte AES-GCM key used to encrypt the authenticator seed at rest.
- ADMIN_SESSION_SIGNING_KEY: separate Base64-encoded 32-byte random key used only to sign admin access tokens.
- SUPABASE_SERVICE_ROLE_KEY: Supabase-provided server-side key; never put it in Scriptable or the Mini App.

Do not set ADMIN_BOOTSTRAP_SECRET again after enrollment. Remove it after successful owner enrollment.

## First-time setup
1. Run BLEFF-STORE-ENROLL.js once and save the TOTP secret in an authenticator app.
2. Confirm enrollment within 20 minutes.
3. Remove ADMIN_BOOTSTRAP_SECRET from Supabase Edge Function secrets.
4. Add ADMIN_SESSION_SIGNING_KEY as Base64 of 32 random bytes in Supabase Edge Function secrets.
5. Run BLEFF-STORE-ADMIN.js in Scriptable and enter the current TOTP code.

## Security model
- No Telegram Mini App admin routes or owner UI.
- No Supabase service-role/secret key, bot token, TOTP seed, or encryption key in Scriptable.
- Access JWTs expire in 10 minutes and are checked against the session row for every API request.
- Refresh tokens are hashed in the database and rotated atomically; logout revokes the session.
- Failed TOTP attempts use the enrollment lockout table/RPCs.
- Every mutation is validated on the server and written to the audit log.
- Product activation is blocked unless supplier_verified=true.
- Products are assigned to a game and a game-specific product category (e.g. Brawl Stars → Gems / Brawl Pass); the database rejects mismatched game/category pairs.\n- Checkout fields are managed per product (text, number, email, select).
- Store banners are public-read only when active; all writes require the authenticated admin API.
- Order status changes use an explicit allowed-transition list. Paid orders can move to processing/completed; pending orders can be cancelled. Refund actions remain disabled until a server-side Telegram Stars refund workflow is implemented.


## Supplier-cost pricing (Scriptable)

Product records support `supplier_cost_rub` (numeric, RUB). When this value is provided, the database calculates `price_stars` on insert/update using:

`ceil(supplier_cost_rub * (1 + game_markup_percent / 100) / star_value_rub)`

- `game_markup_percent` is a JSON object in private `store_settings`, keyed by game UUID. Missing game entries default to 20%.
- `star_value_rub` is the configured RUB equivalent for one Telegram Star. The initial value is 1.0839 RUB and must be updated manually to reflect actual net proceeds/cost assumptions.
- If `supplier_cost_rub` is empty, the product keeps the manually supplied `price_stars` value.
- Existing products are not bulk-repriced when a markup or conversion rate changes. Re-save a product or update its supplier cost to recalculate it.
- Supplier cost is internal admin data; do not expose it in the public catalog or customer-facing product responses.
