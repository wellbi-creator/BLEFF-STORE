import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers });
}

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aa = enc.encode(a);
  const bb = enc.encode(b);
  let diff = aa.length ^ bb.length;
  const max = Math.max(aa.length, bb.length);
  for (let i = 0; i < max; i++) diff |= (aa[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function base32Encode(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(input: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (const char of input.replace(/=+$/g, "").toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("invalid_totp_secret");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(output);
}

async function verifyInitData(initData: string, botToken: string) {
  if (!initData || initData.length > 12_000) return null;
  const params = new URLSearchParams(initData);
  const entries = Array.from(params.entries());
  if (entries.length < 2 || params.getAll("hash").length !== 1) return null;
  const seen = new Set<string>();
  for (const [key] of entries) {
    if (seen.has(key)) return null;
    seen.add(key);
  }
  const hash = params.get("hash") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(hash)) return null;
  const dataCheckString = entries
    .filter(([key]) => key !== "hash")
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const encoder = new TextEncoder();
  const key1 = await crypto.subtle.importKey(
    "raw", encoder.encode("WebAppData"),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const secret = await crypto.subtle.sign("HMAC", key1, encoder.encode(botToken));
  const key2 = await crypto.subtle.importKey(
    "raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const digest = new Uint8Array(await crypto.subtle.sign(
    "HMAC", key2, encoder.encode(dataCheckString),
  ));
  if (!constantTimeEqual(toHex(digest), hash.toLowerCase())) return null;
  const authDate = Number(params.get("auth_date"));
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(authDate) || authDate > now + 30 || now - authDate > 300) return null;
  let user: Record<string, unknown>;
  try {
    user = JSON.parse(params.get("user") ?? "");
  } catch {
    return null;
  }
  if (!Number.isSafeInteger(user.id) || Number(user.id) <= 0) return null;
  return user;
}

async function encryptionKey(): Promise<CryptoKey> {
  const encoded = Deno.env.get("ADMIN_TOTP_ENCRYPTION_KEY") ?? "";
  let raw: Uint8Array;
  try {
    raw = fromBase64(encoded);
  } catch {
    throw new Error("invalid_encryption_key");
  }
  if (raw.length !== 32) throw new Error("invalid_encryption_key");
  return await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function encryptSeed(seed: string, key: CryptoKey): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, key, new TextEncoder().encode(seed),
  );
  return `v1:${toBase64(iv)}:${toBase64(new Uint8Array(encrypted))}`;
}

async function decryptSeed(value: string, key: CryptoKey): Promise<string> {
  const parts = value.split(":");
  if (parts.length !== 3 || parts[0] !== "v1") throw new Error("invalid_encrypted_totp_secret");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(parts[1]) }, key, fromBase64(parts[2]),
  );
  return new TextDecoder().decode(plain);
}

async function totpCode(secret: string, counter: bigint): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", base32Decode(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"],
  );
  const message = new Uint8Array(8);
  let value = counter;
  for (let i = 7; i >= 0; i--) {
    message[i] = Number(value & 255n);
    value >>= 8n;
  }
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, message));
  const offset = mac[mac.length - 1] & 15;
  const binary = ((mac[offset] & 127) << 24) |
    ((mac[offset + 1] & 255) << 16) |
    ((mac[offset + 2] & 255) << 8) |
    (mac[offset + 3] & 255);
  return String(binary % 1_000_000).padStart(6, "0");
}

async function verifyTotp(secret: string, candidate: string): Promise<boolean> {
  if (!/^\d{6}$/.test(candidate)) return false;
  const counter = BigInt(Math.floor(Date.now() / 30_000));
  for (const drift of [-1n, 0n, 1n]) {
    if (constantTimeEqual(await totpCode(secret, counter + drift), candidate)) return true;
  }
  return false;
}

async function rpc<T>(
  url: string, serviceKey: string, name: string, payload: Record<string, unknown>,
): Promise<T> {
  const result = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
    body: JSON.stringify(payload),
  });
  if (!result.ok) throw new Error(`rpc_${name}_failed`);
  return await result.json() as T;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply(405, { error: "method_not_allowed" });

  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
  const adminTelegramId = Deno.env.get("ADMIN_TELEGRAM_ID") ?? "";
  const bootstrapSecret = Deno.env.get("ADMIN_BOOTSTRAP_SECRET") ?? "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

  if (!botToken || !/^\d{1,20}$/.test(adminTelegramId) || !bootstrapSecret ||
      !supabaseUrl || !serviceKey) {
    return reply(503, { error: "admin_enrollment_not_configured" });
  }

  let body: { action?: unknown; initData?: unknown; bootstrapSecret?: unknown; code?: unknown };
  try {
    const raw = await req.text();
    if (raw.length > 16_384) return reply(413, { error: "payload_too_large" });
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: "invalid_json" });
  }

  if (typeof body.action !== "string" ||
      !["begin", "confirm"].includes(body.action) ||
      typeof body.initData !== "string" ||
      typeof body.bootstrapSecret !== "string" ||
      body.bootstrapSecret.length > 256) {
    return reply(400, { error: "invalid_request" });
  }

  const user = await verifyInitData(body.initData, botToken);
  if (!user || String(user.id) !== adminTelegramId) {
    return reply(401, { error: "owner_telegram_auth_required" });
  }

  try {
    const locked = await rpc<boolean>(supabaseUrl, serviceKey, "admin_enrollment_is_locked", {
      p_telegram_user_id: Number(adminTelegramId),
    });
    if (locked) return reply(429, { error: "enrollment_temporarily_locked" });

    if (!constantTimeEqual(body.bootstrapSecret, bootstrapSecret)) {
      await rpc(supabaseUrl, serviceKey, "admin_enrollment_record_failure", {
        p_telegram_user_id: Number(adminTelegramId),
      });
      return reply(401, { error: "bootstrap_invalid" });
    }

    const key = await encryptionKey();

    if (body.action === "begin") {
      const generatedSeed = base32Encode(crypto.getRandomValues(new Uint8Array(20)));
      const encryptedSeed = await encryptSeed(generatedSeed, key);
      const rows = await rpc<Array<{ is_active: boolean; totp_secret_encrypted: string }>>(
        supabaseUrl, serviceKey, "admin_begin_enrollment", {
          p_telegram_user_id: Number(adminTelegramId),
          p_totp_secret_encrypted: encryptedSeed,
        },
      );
      if (!Array.isArray(rows) || rows.length === 0) {
        return reply(409, { error: "admin_already_enrolled" });
      }
      const seed = await decryptSeed(rows[0].totp_secret_encrypted, key);
      await rpc(supabaseUrl, serviceKey, "admin_enrollment_clear_failures", {
        p_telegram_user_id: Number(adminTelegramId),
      });
      const uri = `otpauth://totp/BLEFF%20STORE:owner?secret=${seed}&issuer=BLEFF%20STORE&algorithm=SHA1&digits=6&period=30`;
      return reply(200, {
        status: "totp_setup_required",
        secret: seed,
        otpauthUri: uri,
        instructions: "Add this key to an authenticator app, then send action=confirm with the current 6-digit code.",
      });
    }

    if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) {
      return reply(400, { error: "totp_code_required" });
    }

    const rows = await rpc<Array<{ is_active: boolean; totp_secret_encrypted: string }>>(
      supabaseUrl, serviceKey, "admin_begin_enrollment", {
        p_telegram_user_id: Number(adminTelegramId),
        p_totp_secret_encrypted: "",
      },
    );
    if (!Array.isArray(rows) || rows.length === 0) {
      return reply(409, { error: "enrollment_not_started_or_already_completed" });
    }
    const seed = await decryptSeed(rows[0].totp_secret_encrypted, key);
    if (!await verifyTotp(seed, body.code)) {
      await rpc(supabaseUrl, serviceKey, "admin_enrollment_record_failure", {
        p_telegram_user_id: Number(adminTelegramId),
      });
      return reply(401, { error: "totp_invalid" });
    }

    const activated = await rpc<boolean>(supabaseUrl, serviceKey, "admin_complete_enrollment", {
      p_telegram_user_id: Number(adminTelegramId),
    });
    if (activated !== true) return reply(409, { error: "enrollment_could_not_be_completed" });
    await rpc(supabaseUrl, serviceKey, "admin_enrollment_clear_failures", {
      p_telegram_user_id: Number(adminTelegramId),
    });
    return reply(200, { enrolled: true, message: "Owner TOTP enrollment completed." });
  } catch {
    return reply(503, { error: "admin_enrollment_service_unavailable" });
  }
});
