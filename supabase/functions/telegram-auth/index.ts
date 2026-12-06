import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

function response(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacSha256(key: CryptoKey, value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyInitData(initData: string, botToken: string) {
  const params = new URLSearchParams(initData);
  const entries = Array.from(params.entries());
  if (!initData || entries.length < 2 || params.getAll("hash").length !== 1) return null;

  const hash = params.get("hash") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(hash)) return null;

  const seen = new Set<string>();
  for (const [key] of entries) {
    if (seen.has(key)) return null;
    seen.add(key);
  }

  const dataCheckString = entries
    .filter(([key]) => key !== "hash")
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const encoder = new TextEncoder();
  const secretKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode("WebAppData"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const secret = await hmacSha256(secretKey, botToken);
  const signingKey = await crypto.subtle.importKey(
    "raw",
    secret,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const calculatedHash = toHex(await hmacSha256(signingKey, dataCheckString));
  if (!constantTimeEqual(calculatedHash, hash.toLowerCase())) return null;

  const authDate = Number(params.get("auth_date"));
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(authDate) || authDate > now + 30 || now - authDate > 3600) return null;

  const rawUser = params.get("user");
  if (!rawUser) return null;
  let user: Record<string, unknown>;
  try {
    user = JSON.parse(rawUser);
  } catch {
    return null;
  }
  if (!Number.isSafeInteger(user.id) || Number(user.id) <= 0) return null;
  return user;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response(405, { error: "method_not_allowed" });

  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!botToken || !supabaseUrl || !serviceRoleKey) {
    return response(503, { error: "server_auth_not_configured" });
  }

  let body: { initData?: unknown };
  try {
    const raw = await req.text();
    if (raw.length > 16_384) return response(413, { error: "payload_too_large" });
    body = JSON.parse(raw);
  } catch {
    return response(400, { error: "invalid_json" });
  }
  if (typeof body.initData !== "string" || body.initData.length > 12_000) {
    return response(400, { error: "init_data_required" });
  }

  const user = await verifyInitData(body.initData, botToken);
  if (!user) return response(401, { error: "telegram_auth_invalid_or_expired" });

  const profilePayload = {
    p_telegram_user_id: Number(user.id),
    p_username: typeof user.username === "string" ? user.username : null,
    p_first_name: typeof user.first_name === "string" ? user.first_name : null,
    p_last_name: typeof user.last_name === "string" ? user.last_name : null,
    p_language_code: typeof user.language_code === "string" ? user.language_code : null,
  };

  const rpcResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/upsert_telegram_profile`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": serviceRoleKey,
      "Authorization": `Bearer ${serviceRoleKey}`,
    },
    body: JSON.stringify(profilePayload),
  });

  if (!rpcResponse.ok) {
    return response(502, { error: "profile_sync_failed" });
  }
  const profile = await rpcResponse.json();
  return response(200, {
    authenticated: true,
    user: {
      id: Number(user.id),
      username: profilePayload.p_username,
      firstName: profilePayload.p_first_name,
      lastName: profilePayload.p_last_name,
      languageCode: profilePayload.p_language_code,
    },
    profileId: profile.profile_id,
  });
});
