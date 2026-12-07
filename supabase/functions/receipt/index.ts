import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const jsonHeaders = { "Content-Type": "application/json; charset=utf-8" };
function htmlResponse(status: number, html: string) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    }
  });
}
function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char] ?? char);
}
function page(content: string, title = "Электронный чек · BLEFF STORE") {
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#080d18"><meta name="robots" content="noindex,nofollow"><title>${escapeHtml(title)}</title>
<style>
:root{color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#080d18;color:#f5f7fb}
*{box-sizing:border-box}body{margin:0;min-height:100vh;padding:28px 16px;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 0%,#12305b 0,transparent 55%),#080d18}
.receipt{width:min(100%,520px);border:1px solid #263957;border-radius:24px;background:linear-gradient(160deg,#111e32,#0c1422 55%);padding:26px;box-shadow:0 24px 80px #0008}
.brand{font-size:12px;letter-spacing:.18em;color:#8da9cc;font-weight:800}.brand b{color:#f5f7fb}.status{display:inline-flex;align-items:center;gap:8px;margin:22px 0 12px;padding:8px 12px;border-radius:99px;background:#103b32;color:#79e3bd;font-size:12px;font-weight:800;letter-spacing:.06em}
.dot{width:7px;height:7px;border-radius:50%;background:#48d6a5;box-shadow:0 0 12px #48d6a5}
h1{font-size:26px;line-height:1.15;margin:0 0 8px} .sub{color:#8fa2bc;font-size:14px;margin:0 0 24px}
.order{padding:14px 16px;border:1px solid #263957;border-radius:14px;background:#0a1321;color:#dce7f6;font-weight:700;word-break:break-word}
.rows{margin:20px 0 0}.row{display:flex;justify-content:space-between;gap:18px;padding:14px 0;border-bottom:1px solid #24334a;font-size:14px}.row span:first-child{color:#91a3bc;flex:0 0 38%}.row strong{text-align:right;overflow-wrap:anywhere;font-weight:650}.total{display:flex;justify-content:space-between;align-items:center;padding:20px 0 4px;font-size:15px}.total strong{font-size:25px;color:#75b9ff}
.actions{display:flex;gap:10px;margin-top:24px}.actions button{flex:1;border:0;border-radius:13px;padding:14px 12px;font-size:14px;font-weight:800;cursor:pointer}.primary{background:#2777e8;color:white}.secondary{background:#1b2b42;color:#dbe8fb}
.note{font-size:12px;line-height:1.55;color:#7f91aa;margin:22px 0 0}.footer{text-align:center;color:#71849e;font-size:11px;letter-spacing:.12em;margin-top:24px}
@media(max-width:390px){.receipt{padding:21px}.row{font-size:13px}.row span:first-child{flex-basis:34%}}
@media print{body{background:white;color:#111;padding:0;display:block}.receipt{box-shadow:none;border:0;background:white;color:#111;width:100%;max-width:none}.brand,.sub,.row span:first-child,.note,.footer{color:#555}.order{background:white;color:#111;border-color:#ccc}.row{border-color:#ddd}.total strong{color:#111}.status{background:#e8f7f1;color:#14694c}.actions{display:none}}
</style></head><body>${content}</body></html>`;
}
Deno.serve(async (req: Request) => {
  if (req.method !== "GET") return htmlResponse(405, page("<main class='receipt'><h1>Метод не поддерживается</h1></main>"));
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return htmlResponse(404, page("<main class='receipt'><div class='brand'>BLEFF <b>STORE</b></div><h1>Чек не найден</h1><p class='sub'>Проверь ссылку из сообщения бота.</p></main>"));
  }
  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return htmlResponse(503, page("<main class='receipt'><h1>Чек временно недоступен</h1><p class='sub'>Попробуй открыть ссылку немного позже.</p></main>"));
  try {
    const response = await fetch(url + "/rest/v1/rpc/get_storefront_receipt", {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": service, "Authorization": "Bearer " + service },
      body: JSON.stringify({ p_token: token })
    });
    if (!response.ok) throw new Error("receipt_lookup_failed");
    const receipt = await response.json();
    if (!receipt || typeof receipt !== "object" || !receipt.order_number) {
      return htmlResponse(404, page("<main class='receipt'><div class='brand'>BLEFF <b>STORE</b></div><h1>Чек не найден</h1><p class='sub'>Ссылка недействительна или чек не существует.</p></main>"));
    }
    const paidAt = String(receipt.paid_at ?? "");
    const content = `<main class="receipt">
      <div class="brand">BLEFF <b>STORE</b> <span style="float:right">ЭЛЕКТРОННЫЙ ЧЕК</span></div>
      <div class="status"><i class="dot"></i> ОПЛАЧЕНО</div>
      <h1>Спасибо за покупку! 💙</h1>
      <p class="sub">Подтверждение оплаты заказа в BLEFF STORE</p>
      <div class="order">${escapeHtml(receipt.order_number)}</div>
      <section class="rows">
        <div class="row"><span>Игра</span><strong>${escapeHtml(receipt.game_name)}</strong></div>
        <div class="row"><span>Товар</span><strong>${escapeHtml(receipt.product_name)}</strong></div>
        <div class="row"><span>Способ оплаты</span><strong>${escapeHtml(receipt.payment_method)}</strong></div>
        <div class="row"><span>ID транзакции</span><strong>${escapeHtml(receipt.transaction_id)}</strong></div>
        <div class="row"><span>Дата оплаты</span><strong><time id="paid-at" datetime="${escapeHtml(paidAt)}">${escapeHtml(paidAt)}</time></strong></div>
        <div class="total"><span>Итого</span><strong>${escapeHtml(receipt.total_stars)} ⭐</strong></div>
      </section>
      <div class="actions"><button class="primary" onclick="window.print()">Сохранить чек</button><button class="secondary" onclick="window.print()">Печать</button></div>
      <p class="note">Это электронное подтверждение оплаты BLEFF STORE. Оно не является фискальным кассовым чеком. Если у тебя возник вопрос по заказу, сохрани номер заказа и обратись в поддержку магазина.</p>
      <div class="footer">BLEFF STORE · GAME ON</div>
    </main>
    <script>const el=document.getElementById("paid-at");if(el&&el.dateTime){const d=new Date(el.dateTime);if(!Number.isNaN(d.getTime()))el.textContent=d.toLocaleString("ru-RU",{dateStyle:"long",timeStyle:"short"});}</script>`;
    return htmlResponse(200, page(content, "Чек " + String(receipt.order_number) + " · BLEFF STORE"));
  } catch (error) {
    console.error("[receipt] lookup_failed", String(error));
    return htmlResponse(503, page("<main class='receipt'><div class='brand'>BLEFF <b>STORE</b></div><h1>Не удалось загрузить чек</h1><p class='sub'>Попробуй открыть ссылку немного позже.</p></main>"));
  }
});
