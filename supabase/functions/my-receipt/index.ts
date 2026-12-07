import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
const respond = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return respond(405, { error: "method_not_allowed" });

  const base = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!base || !service || !botToken) return respond(503, { error: "server_not_configured" });

  let body: { initData?: unknown; orderNumber?: unknown };
  try {
    const raw = await req.text();
    if (raw.length > 16_384) return respond(413, { error: "payload_too_large" });
    body = JSON.parse(raw);
  } catch {
    return respond(400, { error: "invalid_json" });
  }
  if (typeof body.initData !== "string" || typeof body.orderNumber !== "string" ||
      !/^BLF-[A-Za-z0-9-]{5,64}$/.test(body.orderNumber)) {
    return respond(400, { error: "invalid_request" });
  }

  const auth = await fetch(base + "/functions/v1/telegram-auth", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: service },
    body: JSON.stringify({ initData: body.initData }),
  });
  if (!auth.ok) return respond(401, { error: "telegram_auth_invalid_or_expired" });
  const authData = await auth.json();
  const telegramUserId = Number(authData?.user?.id);
  if (!Number.isSafeInteger(telegramUserId) || telegramUserId <= 0) {
    return respond(401, { error: "telegram_auth_invalid_or_expired" });
  }

  const lookup = await fetch(base + "/rest/v1/rpc/get_my_storefront_receipt", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: service,
      Authorization: "Bearer " + service,
    },
    body: JSON.stringify({ p_telegram_user_id: telegramUserId, p_order_number: body.orderNumber }),
  });
  if (!lookup.ok) {
    console.error("[my-receipt] lookup failed", lookup.status);
    return respond(502, { error: "receipt_lookup_failed" });
  }
  const receipt = await lookup.json();
  if (!receipt) return respond(202, { pending: true });
  return respond(200, { receipt });
});
