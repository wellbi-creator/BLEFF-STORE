# BLEFF STORE — architecture baseline

## Trust boundaries

1. The Telegram Mini App is an untrusted client. Its raw Telegram initData is sent to the backend and verified server-side, including auth_date freshness and HMAC signature.
2. Never authorize from initDataUnsafe, client-supplied Telegram IDs, client prices, product names, or order statuses.
3. The browser receives only the Supabase publishable key. Supabase secret/service-role keys, Telegram bot token, webhook secret, and admin signing secrets stay in server-side secret storage.
4. Scriptable is an admin client, not a trusted environment. Every admin request is authorized by the Admin API; hiding an endpoint or embedding a key is not security.
5. Payment success is recognized only from a verified Telegram successful_payment update. Client redirects and pre_checkout_query are not proof of payment.

## Payments

- Telegram Stars currency is XTR for digital goods sold inside Telegram.
- The backend calculates the amount from the active product/variant record.
- Create a pending order and payment intent with an idempotency key before issuing an invoice.
- Answer pre_checkout_query after revalidating order ownership, amount, currency, and state.
- Confirm fulfillment eligibility only after successful_payment; enforce uniqueness on Telegram charge identifiers.
- Refunds are a separate privileged workflow with recent re-authentication and audit records.

## Admin security

- Owner identity is provisioned out-of-band; there is no public self-service admin registration.
- Use short-lived access sessions, rotating refresh credentials, revocation, rate limits, TOTP, and audit events.
- Keep Scriptable client source free of privileged credentials. Store session material in iOS Keychain where supported.
- Critical actions require recent TOTP/re-authentication.
- Treat a compromised iPhone or Telegram account as a remaining risk; provide global session revocation.

## Database access

- Enable RLS on every table in exposed schemas.
- Policies must enforce row ownership and operation-specific rules; authenticated role alone is not authorization.
- Do not expose admin tables or privileged RPCs to anon/authenticated clients.
- New Supabase projects no longer automatically expose new public tables through the Data API; explicitly review Data API exposure and grants for every table.
- Avoid SECURITY DEFINER unless there is a documented, reviewed need; keep privileged functions out of exposed schemas.

## Delivery model

Orders are manually fulfilled by the owner. Product records must not be enabled until the supply route, recipient fields, regional limitations, and proof-of-delivery workflow are verified.
