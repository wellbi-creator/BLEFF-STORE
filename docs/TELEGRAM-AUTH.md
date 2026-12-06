# Telegram Mini App authentication

The `telegram-auth` Edge Function verifies the raw Telegram Mini App `initData` using the bot token. It rejects duplicate query keys, invalid HMAC signatures, malformed users, and auth data older than one hour. It never trusts `initDataUnsafe` or a client-supplied Telegram ID.

## Required server secret

Set `TELEGRAM_BOT_TOKEN` in Supabase Edge Function secrets. Never put it in Vite variables, the browser, Scriptable, or Git.

Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. The service role is used only server-side to call a restricted RPC.

## Endpoint

`POST /functions/v1/telegram-auth`

JSON body: `{"initData":"<raw Telegram.WebApp.initData>"}`

Success returns a minimal verified Telegram profile and the internal profile UUID. Failure responses do not disclose signature details.

## Deployment

Deploy with JWT verification disabled only because Telegram signs `initData` itself and the function performs HMAC verification. Every future order/payment endpoint must independently authenticate its request; this response is not a reusable bearer token.

## Operational notes

- Never log raw initData, bot tokens, service-role keys, or full payment payloads.
- Keep the one-hour auth-data age limit unless the threat model is reviewed.
- Apply edge-level rate limiting / abuse monitoring before public launch.
