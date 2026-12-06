# Scriptable owner console — Admin API contract

Scriptable is the owner's iPhone client. It must not connect to Supabase with a service-role or secret key. All privileged reads and writes go through a dedicated HTTPS Admin API.

## Authentication lifecycle

1. The owner is provisioned out-of-band on the server. There is no public admin signup or client-controlled role assignment.
2. First-time enrollment uses a one-time bootstrap flow configured server-side and TOTP enrollment.
3. The API issues a short-lived access token and a rotating refresh token after successful authentication.
4. Scriptable stores session credentials in the iOS Keychain using the supported Scriptable Keychain API. Never store bot tokens, database secrets, TOTP seeds, or signing keys in the script.
5. The API supports logout, session revocation, and revoke-all-sessions.
6. Apply rate limits, failed-login backoff, idle expiry, and audit events.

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

- TLS only; reject unexpected origins and malformed payloads.
- Validate access tokens server-side and bind sessions to the provisioned owner.
- Never trust a user ID, role, price, order state, or product availability supplied by the Scriptable client.
- Use strict input schemas, rate limits, and idempotency keys for mutations.
- Do not log access tokens, TOTP codes, payment payloads, or customer secrets.
- Keep service-role credentials and Telegram bot tokens exclusively in server-side secret storage.

Scriptable's exact Keychain and UI capabilities must be tested on-device before implementation. Do not assume biometric authentication is available.
