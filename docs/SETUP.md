# Local setup

## Requirements

- Node.js 22.12+ (recommended for the current Vite toolchain)
- npm
- A separate Supabase project for BLEFF STORE
- Telegram bot created through BotFather (later implementation phase)

## Run the Mini App shell

1. Clone the repository and switch to the development branch:
   `git checkout develop`
2. Install dependencies:
   `npm install`
3. Copy `.env.example` to `.env.local`.
4. Fill in only the browser-safe values:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_API_BASE_URL` (when the backend is deployed)
5. Start the development server:
   `npm run dev`

Run `npm run typecheck` and `npm run build` before submitting changes.

## Secret handling

Do not place Telegram bot tokens, Supabase service-role/secret keys, webhook secrets, TOTP seeds, or admin signing keys in `VITE_*` variables. Vite embeds those values into browser assets.

Server-only secrets must be configured in the hosting provider's secret manager or Supabase Edge Function secrets. Do not commit `.env.local`.

## Supabase setup

Create a new, dedicated Supabase project for BLEFF STORE. Do not reuse the database of another app. Before enabling the Data API for any table, review its grants and RLS policies. New public tables are not automatically exposed by default in current Supabase projects.

Database migrations will be added only after the access model and policies have been reviewed.
