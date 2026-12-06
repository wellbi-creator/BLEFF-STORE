# Scriptable owner console — Admin API contract

The only admin interface is Scriptable on the owner's iPhone. The Telegram Mini App is customer-only and must not contain admin screens, links, or management controls. There is no web admin dashboard.

Scriptable calls a dedicated HTTPS Admin API hosted as Supabase Edge Functions. It must never connect to Supabase with a service-role or secret key.

## Initial owner enrollment

1. Set ADMIN_TELEGRAM_ID, ADMIN_BOOTSTRAP_SECRET, and ADMIN_TOTP_ENCRYPTION_KEY in Supabase Edge Function secrets.
2. Run scriptable/BLEFF-STORE-ENROLL.js in Scriptable and enter the bootstrap secret.
3. The server atomically consumes the one-time bootstrap claim, creates the pending owner row, and generates a TOTP seed encrypted at rest with AES-256-GCM.
4. Save the TOTP seed in an authenticator app and confirm using a current six-digit code within 20 minutes.
5. After successful enrollment, remove ADMIN_BOOTSTRAP_SECRET from Supabase secrets. Never reuse it.
6. If the TOTP seed was not saved, do not attempt to reuse the bootstrap secret. A controlled server-side reset is required.

The bootstrap secret is a high-entropy one-time setup credential. The TOTP seed is never stored in Scriptable or returned after the initial response. Scriptable's Keychain is reserved for later short-lived session credentials.

## Authentication lifecycle

- Owner identity is fixed by server-side ADMIN_TELEGRAM_ID; no client can create or assign an administrator.
- Enrollment is performed only in Scriptable. Telegram Mini App initData is not used by Scriptable.
- Subsequent login will require a dedicated owner authentication flow, TOTP verification, short-lived access credentials, rotating refresh credentials, revocation, lockout, and audit events.
- Scriptable will store only session credentials in the iOS Keychain using the supported Scriptable Keychain API.
- No public admin signup or client-controlled role assignment exists.

## Required API capabilities

- Read dashboard metrics and recent orders.
- List, create, edit, pause, and archive categories and products.
- Manage product variants, Stars prices, product fields, images, banners, and promotions.
- View orders and payment events.
- Change allowed order statuses with server-side transition validation.
- View support requests.
- Read audit history and active sessions.
- Revoke a session or all sessions.

## Critical operations

Refunds, changes to security settings, and other sensitive operations require fresh TOTP/re-authentication. Every mutation records actor, action, target, timestamp, request ID, and a redacted before/after snapshot.

## Security requirements

- TLS only; reject malformed payloads.
- Validate access tokens server-side and bind sessions to the provisioned owner.
- Never trust a user ID, role, price, order state, or product availability supplied by Scriptable.
- Use strict input schemas, rate limits, idempotency keys for mutations, failed-login backoff, and idle expiry.
- Do not log access tokens, bootstrap secrets, TOTP codes, payment payloads, or customer secrets.
- Keep service-role credentials and Telegram bot tokens exclusively in server-side secret storage.
