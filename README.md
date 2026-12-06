# BLEFF STORE

Telegram-first digital goods storefront built as a Telegram Bot + Telegram Mini App.

## Project status

Initial repository bootstrap. Active development will take place on the `develop` branch; `main` is reserved for stable releases.

## Planned architecture

- Mini App: React, TypeScript, Vite, Tailwind CSS, Framer Motion.
- Telegram bot: Node.js + TypeScript; Telegram Stars payments (XTR).
- Backend: Supabase PostgreSQL and Edge Functions.
- Admin: owner-operated Scriptable iOS client calling a protected HTTPS Admin API.
- Hosting: Vercel.

## Product categories

1. Brawl Stars
2. PUBG Mobile
3. Free Fire
4. Roblox
5. Standoff 2
6. Mobile Legends
7. Clash of Clans
8. Genshin Impact
9. Telegram Premium

Products will only be enabled after their supply method, delivery process, and regional restrictions have been verified.

## Security principles

- Validate Telegram Mini App initData on the server; never trust client-supplied identity or prices.
- Keep Telegram bot tokens and Supabase service-role credentials in server-side secrets only.
- Enforce authorization and row-level security at the backend/database boundary.
- Keep privileged administration behind a dedicated authenticated Admin API.
- Make payment processing idempotent and confirm orders only from verified Telegram payment updates.
- Record administrative actions and payment/order state transitions for auditability.

## Development

See the project documentation added during implementation for setup, environment variables, database migrations, deployment, and operational procedures.

Never commit secrets, access tokens, private keys, or production customer data.
