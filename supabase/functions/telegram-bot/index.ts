import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const headers = {"Content-Type":"application/json; charset=utf-8"};
const reply = (status:number, body:Record<string,unknown>) => new Response(JSON.stringify(body),{status,headers});
async function api(token:string, method:string, payload:Record<string,unknown>) {
  const r=await fetch("https://api.telegram.org/bot"+token+"/"+method,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
  const data=await r.json().catch(()=>null);
  if(!r.ok || data?.ok!==true) throw new Error("telegram_"+method+"_failed");
  return data.result;
}
async function rpc(url:string,key:string,name:string,payload:Record<string,unknown>) {
  const r=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{"Content-Type":"application/json","apikey":key,"Authorization":"Bearer "+key},body:JSON.stringify(payload)});
  const data=await r.json().catch(()=>null);
  if(!r.ok) throw new Error("database_"+name+"_failed");
  return data;
}
async function secretFor(token:string) {
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
Deno.serve(async(req:Request)=>{
  if(req.method!=="POST") return reply(405,{error:"method_not_allowed"});
  const token=Deno.env.get("TELEGRAM_BOT_TOKEN");
  const url=Deno.env.get("SUPABASE_URL");
  const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!token||!url||!service) return reply(503,{error:"bot_not_configured"});
  const expected=await secretFor(token);
  if(req.headers.get("x-telegram-bot-api-secret-token")!==expected) return reply(401,{error:"webhook_secret_invalid"});
  let update:Record<string,any>;
  try { const raw=await req.text(); if(raw.length>100000) return reply(413,{error:"payload_too_large"}); update=JSON.parse(raw); }
  catch { return reply(400,{error:"invalid_json"}); }

  try {
    if(update.pre_checkout_query) {
      const q=update.pre_checkout_query;
      const allowed=await rpc(url,service,"check_storefront_precheckout",{
        p_invoice_payload:q.invoice_payload,
        p_telegram_user_id:Number(q.from?.id),
        p_total_amount:Number(q.total_amount),
        p_currency:q.currency
      });
      await api(token,"answerPreCheckoutQuery",{
        pre_checkout_query_id:q.id,
        ok:allowed===true,
        ...(allowed===true?{}:{error_message:"Этот счёт недействителен или уже оплачен. Создай новый заказ в BLEFF STORE."})
      });
      return reply(200,{ok:true});
    }

    const message=update.message;
    if(message?.successful_payment) {
      const payment=message.successful_payment;
      const order=await rpc(url,service,"record_storefront_payment",{
        p_invoice_payload:payment.invoice_payload,
        p_telegram_user_id:Number(message.from?.id),
        p_total_amount:Number(payment.total_amount),
        p_currency:payment.currency,
        p_telegram_payment_charge_id:payment.telegram_payment_charge_id,
        p_telegram_provider_charge_id:payment.provider_payment_charge_id??"",
        p_raw_payment_data:payment
      });
      const candidateToken=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
      const savedReceipt=await rpc(url,service,"create_or_get_storefront_receipt",{
        p_order_id:order.order_id,
        p_candidate_token:candidateToken
      });
      const receiptUrl=url.replace(/\/+$/,"")+"/functions/v1/receipt?token="+encodeURIComponent(savedReceipt.token);
      const buyerText="Спасибо за покупку! 💙\\n\\nОплата заказа "+order.order_number+" подтверждена.\\nЗаявка передана в обработку — мы пришлём отдельное сообщение, когда пополнение будет выполнено.\\n\\nНиже доступен электронный чек.";
      await api(token,"sendMessage",{
        chat_id:Number(message.chat.id),
        text:buyerText,
        reply_markup:{inline_keyboard:[[{text:"🧾 Открыть мой чек",url:receiptUrl}]]}
      });
      if(order?.already_paid!==true) {
        const adminId=Deno.env.get("ADMIN_TELEGRAM_ID");
        if(adminId) {
          const fields=order.customer_fields??{};
          const details=Object.entries(fields).map(([k,v])=>k+": "+String(v)).join("\n")||"Не требуются";
          const adminText="🛒 НОВЫЙ ОПЛАЧЕННЫЙ ЗАКАЗ\n\n"+order.order_number+"\nИгра: "+(order.game_name??"—")+"\nТовар: "+order.product_name+"\nЦена: "+order.total_stars+" ⭐\nПокупатель Telegram ID: "+order.telegram_user_id+"\nДанные игрока:\n"+details+"\n\nОткрой Scriptable → Заказы для обработки.";
          await api(token,"sendMessage",{chat_id:Number(adminId),text:adminText});
        }
      }
      return reply(200,{ok:true});
    }

    if(message?.text && /^\/start(?:\s|$)/.test(message.text)) {
      const welcome="👋 Добро пожаловать в BLEFF STORE!\n\nТвой игровой мир — в одном магазине! 🎮\n\n💎 Пополнения популярных игр\n⭐ Оплата через Telegram Stars\n🔥 Удобное оформление заказов\n\nВыбирай игру и прокачивай свой игровой опыт вместе с BLEFF STORE! 💙";
      await api(token,"sendMessage",{
        chat_id:Number(message.chat.id),text:welcome,
        reply_markup:{inline_keyboard:[[{text:"🛒 Открыть магазин",web_app:{url:"https://wellbi-creator.github.io/BLEFF-STORE/"}}]]}
      });
      return reply(200,{ok:true});
    }
    return reply(200,{ok:true,ignored:true});
  } catch(e) {
    console.error("[telegram-bot] update_failed",String(e));
    return reply(500,{error:"update_processing_failed"});
  }
});
