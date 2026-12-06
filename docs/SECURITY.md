# Security checklist

## Secrets
- [ ] No secrets committed to Git.
- [ ] Browser environment contains only the Supabase publishable key and project URL.
- [ ] Bot token, webhook secret, service-role/secret key, TOTP encryption key, and signing keys exist only in server-side secret storage.
- [ ] Rotate any secret that was ever pasted into source control, chat, logs, or a client app.

## Telegram
- [ ] Verify raw initData HMAC server-side using the bot token-derived secret.
- [ ] Reject stale auth_date values and malformed payloads.
- [ ] Never trust initDataUnsafe for authorization.
- [ ] Verify webhook secret token and Telegram update origin.
- [ ] Make webhook processing idempotent.

## Database/API
- [ ] RLS enabled for every exposed table.
- [ ] Ownership predicates protect every user-owned row.
- [ ] Admin data and privileged functions are not exposed to public client roles.
- [ ] Server recalculates prices and validates product availability.
- [ ] Rate limits and input validation are applied at the API boundary.
- [ ] Data API table exposure and SQL grants are explicitly reviewed.

## Payments
- [ ] Only successful_payment marks an order paid.
- [ ] Unique constraints protect Telegram charge IDs.
- [ ] Duplicate webhook deliveries do not duplicate orders or fulfillment.
- [ ] Refunds require admin authorization and audit logging.

## Admin
- [ ] Owner allowlist is provisioned outside public signup.
- [ ] TOTP enrollment and recovery procedure are documented.
- [ ] Sessions expire, rotate, and can be revoked globally.
- [ ] Sensitive actions require recent re-authentication.
- [ ] Every admin mutation is audit logged.
