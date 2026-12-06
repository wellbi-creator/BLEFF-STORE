// BLEFF STORE — Admin Console for Scriptable (iPhone)
// The only management interface. No service-role key or bot token is stored here.

const BASE = "https://inejzjeefefmjgayjpeq.supabase.co/functions/v1";
const AUTH_URL = BASE + "/admin-auth";
const API_URL = BASE + "/admin-api";
const ACCESS_KEY = "bleff_admin_access_v1";
const REFRESH_KEY = "bleff_admin_refresh_v1";

function saveTokens(data) { Keychain.set(ACCESS_KEY,data.accessToken); Keychain.set(REFRESH_KEY,data.refreshToken); }
function clearTokens() { if(Keychain.contains(ACCESS_KEY))Keychain.remove(ACCESS_KEY); if(Keychain.contains(REFRESH_KEY))Keychain.remove(REFRESH_KEY); }
async function post(url,body,bearer) {
  const req=new Request(url); req.method="POST"; req.timeoutInterval=30;
  req.headers={"Content-Type":"application/json"}; if(bearer)req.headers.Authorization="Bearer "+bearer;
  req.body=JSON.stringify(body); const raw=await req.loadString(); let json;
  try{json=JSON.parse(raw);}catch{throw new Error("Сервер вернул некорректный ответ.");}
  const status=req.response?req.response.statusCode:0;
  if(status<200||status>=300)throw new Error(json.error||("HTTP "+status)); return json;
}
async function promptText(title,message,value,secure) {
  const a=new Alert();a.title=title;a.message=message;
  if(secure)a.addSecureTextField("Значение",value||"");else a.addTextField("Значение",value||"");
  a.addCancelAction("Отмена");a.addAction("Сохранить");
  // Scriptable returns 0 for the first regular action; cancel is -1.
  return (await a.presentAlert())===0?a.textFieldValue(0).trim():null;
}
async function yesNo(title,message){const a=new Alert();a.title=title;a.message=message;a.addCancelAction("Нет");a.addAction("Да");return(await a.presentAlert())===0;}
async function choose(title,values){const a=new Alert();a.title=title;values.forEach(v=>a.addAction(v));a.addCancelAction("Отмена");const i=await a.presentSheet();return i<0||i>=values.length?-1:i;}
async function message(title,text){const a=new Alert();a.title=title;a.message=text;a.addAction("ОК");await a.presentAlert();}
async function login(){
 const code=await promptText("BLEFF STORE","Введи текущий 6-значный код из приложения-аутентификатора.","",true);if(!code)return false;
 const result=await post(AUTH_URL,{action:"login",code});saveTokens(result);return true;
}
async function refreshSession(){
 const refresh=Keychain.contains(REFRESH_KEY)?Keychain.get(REFRESH_KEY):"";if(!refresh)return false;
 try{saveTokens(await post(AUTH_URL,{action:"refresh",refreshToken:refresh}));return true;}catch{clearTokens();return false;}
}
async function ensureLogin(){if(Keychain.contains(ACCESS_KEY)&&Keychain.contains(REFRESH_KEY)&&await refreshSession())return true;return await login();}
async function api(action,payload){
 let access=Keychain.contains(ACCESS_KEY)?Keychain.get(ACCESS_KEY):"";
 try{return(await post(API_URL,{action,payload:payload||{}},access)).data;}
 catch(e){if(String(e.message).indexOf("access_token")>=0||String(e.message).indexOf("session_revoked")>=0){
   if(!(await refreshSession()))throw e;access=Keychain.get(ACCESS_KEY);return(await post(API_URL,{action,payload:payload||{}},access)).data;
 }throw e;}
}
function stars(n){return Number(n||0).toLocaleString("ru-RU")+" ⭐";}
function statusName(s){const m={awaiting_payment:"Ожидает оплату",paid:"Оплачен",processing:"В обработке",completed:"Выполнен",cancelled:"Отменён",refunded:"Возвращён",failed:"Ошибка",draft:"Черновик",active:"Активен",paused:"Приостановлен",archived:"Архив",pending_review:"На проверке",open:"Открыто",in_progress:"В работе",answered:"Отвечено",closed:"Закрыто"};return m[s]||s||"—";}
async function dashboard(){const d=await api("dashboard.summary");await message("BLEFF STORE · Обзор","Всего заказов: "+d.orders_total+"\nОжидают оплату: "+d.orders_waiting+"\nВ обработке: "+d.orders_processing+"\nВыполнено: "+d.orders_completed+"\nАктивных товаров: "+d.products_active+"\nОборот за месяц: "+stars(d.revenue_stars));}
async function editCategory(c){
 const name=await promptText("Название категории","Название",c?c.name:"");if(name===null)return;
 const slug=await promptText("Slug","Латиница, нижний регистр",c?c.slug:name.toLowerCase().replace(/[^a-z0-9]+/g,"-"));if(slug===null)return;
 const description=await promptText("Описание","Краткое описание",c?c.description:"");if(description===null)return;
 const icon=await promptText("Иконка","Emoji или короткая метка",c?c.icon:"");if(icon===null)return;
 const statuses=["pending_review","active","paused"],si=await choose("Статус категории",statuses.map(statusName));if(si<0)return;
 await api("categories.save",{id:c?c.id:null,name,slug,description,icon,image_url:c?c.image_url:null,sort_order:c?c.sort_order:0,status:statuses[si]});
 await message("Готово","Категория сохранена.");
}
async function categoriesMenu(){
 const list=await api("categories.list"),labels=list.map(c=>c.name+" · "+statusName(c.status));labels.push("＋ Добавить категорию");
 const i=await choose("Категории · "+list.length,labels);if(i<0)return;await editCategory(i===list.length?null:list[i]);
}
async function editProduct(p,categories){
 if(!categories.length)return await message("Нет категорий","Сначала создай категорию.");
 const name=await promptText("Название товара","Например, 100 Gems",p?p.name:"");if(name===null)return;
 const slug=await promptText("Slug товара","Уникальный идентификатор",p?p.slug:name.toLowerCase().replace(/[^a-z0-9]+/g,"-"));if(slug===null)return;
 const ci=await choose("Категория",categories.map(c=>c.name));if(ci<0)return;
 const pt=await promptText("Цена в Telegram Stars","Только целое число XTR",p?String(p.price_stars):"");if(pt===null)return;
 const price=Number(pt);if(!Number.isInteger(price)||price<=0)return await message("Ошибка","Цена должна быть целым числом больше нуля.");
 const description=await promptText("Описание","Описание товара",p?p.description:"");if(description===null)return;
 const image=await promptText("URL изображения","HTTPS-ссылка или пусто",p?p.image_url:"");if(image===null)return;
 const region=await promptText("Региональные ограничения","Укажи регион/условия или оставь пустым",p?p.region_restrictions:"");if(region===null)return;
 const games=await api("games.list"),relevant=games.filter(g=>g.category_id===categories[ci].id);
 const gameChoices=["Без привязки к игре"].concat(relevant.map(g=>g.name));
 const gi=await choose("Игра / продукт",gameChoices);if(gi<0)return;
 const gameId=gi===0?null:relevant[gi-1].id;
 const verified=await yesNo("Поставщик проверен?","Подтверждён ли поставщик и разрешён ли способ передачи?");
 const statuses=["draft","paused","active"],si=await choose("Статус товара",statuses.map(statusName));if(si<0)return;
 const status=statuses[si];if(status==="active"&&!verified)return await message("Публикация запрещена","Активировать товар можно только после проверки поставщика и способа передачи.");
 await api("products.save",{id:p?p.id:null,category_id:categories[ci].id,game_id:gameId,slug,name,description,image_url:image,price_stars:price,compare_at_stars:p?p.compare_at_stars:null,delivery_method:"manual",supplier_verified:verified,region_restrictions:region,status,is_featured:p?p.is_featured:false,sort_order:p?p.sort_order:0,metadata:p?p.metadata:{}});
 await message("Готово","Товар сохранён.");
}
async function productsMenu(){
 const [list,cats]=await Promise.all([api("products.list"),api("categories.list")]);const labels=list.map(p=>p.name+" · "+stars(p.price_stars)+" · "+statusName(p.status));labels.push("＋ Добавить товар");
 const i=await choose("Товары · "+list.length,labels);if(i<0)return;await editProduct(i===list.length?null:list[i],cats);
}
async function ordersMenu(){
 const list=await api("orders.list");if(!list.length)return await message("Заказы","Пока заказов нет.");
 const i=await choose("Последние заказы",list.map(o=>"#"+o.order_number+" · "+stars(o.total_stars)+" · "+statusName(o.status)));if(i<0)return;
 const o=list[i],items=(o.items||[]).map(x=>x.product_name_snapshot+" × "+x.quantity).join("\n");
 const details="Заказ #"+o.order_number+"\nСумма: "+stars(o.total_stars)+"\nСтатус: "+statusName(o.status)+"\nСоздан: "+new Date(o.created_at).toLocaleString("ru-RU")+"\n\nТовары:\n"+items+"\n\nПлатёж: "+(o.payment?statusName(o.payment.status):"не найден")+"\nID: "+o.id;
 let opts=[];if(o.status==="awaiting_payment")opts=["Отменить заказ","Отметить как ошибочный"];if(o.status==="paid")opts=["В обработку","Выполнен"];if(o.status==="processing")opts=["Выполнен"];
 const i2=await choose(details,opts.length?opts:["Закрыть"]);if(i2<0||!opts.length)return;
 const map={"Отменить заказ":"cancelled","Отметить как ошибочный":"failed","В обработку":"processing","Выполнен":"completed"};
 const status=map[opts[i2]];if(!(await yesNo("Подтверди действие","Изменить статус на «"+statusName(status)+"»?")))return;
 await api("orders.status",{id:o.id,status});await message("Заказ обновлён","Новый статус: "+statusName(status));
}
async function promosMenu(){
 const list=await api("promos.list"),labels=list.map(p=>p.code+" · "+p.discount_value+(p.discount_type==="percent"?"%":" ⭐")+" · "+(p.is_active?"включён":"выключен"));labels.push("＋ Создать промокод");
 const i=await choose("Промокоды",labels);if(i<0)return;const p=i===list.length?null:list[i];
 const code=await promptText("Промокод","Код",p?p.code:"");if(code===null)return;
 const t=await choose("Тип скидки",["Проценты","Фиксированная скидка в Stars"]);if(t<0)return;
 const value=await promptText("Размер скидки","Целое число",p?String(p.discount_value):"");if(value===null)return;
 const n=Number(value);if(!Number.isInteger(n)||n<=0)return await message("Ошибка","Укажи целое число больше нуля.");
 const max=await promptText("Лимит использований","Пусто = без лимита",p&&p.max_uses?String(p.max_uses):"");if(max===null)return;
 const active=await yesNo("Активировать?","Промокод будет доступен покупателям.");
 await api("promos.save",{id:p?p.id:null,code,discount_type:t===0?"percent":"fixed_stars",discount_value:n,max_uses:max||null,is_active:active});
 await message("Готово","Промокод сохранён.");
}
async function settingsMenu(){
 const list=await api("settings.list"),labels=list.map(s=>s.key+" = "+JSON.stringify(s.value));labels.push("＋ Добавить настройку");
 const i=await choose("Настройки магазина",labels);if(i<0)return;const old=i===list.length?null:list[i];
 const key=await promptText("Ключ настройки","Например, support_url",old?old.key:"");if(key===null)return;
 const raw=await promptText("Значение JSON","Строка, число, true/false или JSON",old?JSON.stringify(old.value):"");if(raw===null)return;
 let value;try{value=JSON.parse(raw);}catch{value=raw;}
 await api("settings.save",{key,value,description:old?old.description:""});await message("Готово","Настройка сохранена.");
}
async function supportMenu(){
 const list=await api("support.list");if(!list.length)return await message("Поддержка","Обращений пока нет.");
 const i=await choose("Обращения",list.map(t=>t.subject+" · "+statusName(t.status)));if(i<0)return;const t=list[i];
 const states=["open","in_progress","answered","closed"],n=await choose(t.subject+"\n\n"+t.message+"\n\nID: "+t.id,states.map(statusName));if(n<0)return;
 await api("support.status",{id:t.id,status:states[n]});await message("Готово","Статус обращения обновлён.");
}
async function auditMenu(){const list=await api("audit.list");await message("Журнал действий",list.slice(0,40).map(x=>new Date(x.created_at).toLocaleString("ru-RU")+" · "+x.action+" · "+(x.resource_type||"")).join("\n")||"Записей пока нет.");}
async function logout(){
 const access=Keychain.contains(ACCESS_KEY)?Keychain.get(ACCESS_KEY):"";if(access){try{await post(AUTH_URL,{action:"logout"},access);}catch{}}
 clearTokens();await message("Выход выполнен","Сессия отозвана.");
}
async function main(){
 let authenticated=false;
 try{authenticated=await ensureLogin();}
 catch(e){await message("Ошибка входа",String(e.message||e));return;}
 if(!authenticated)return;
 while(true){
  const i=await choose("BLEFF STORE · ADMIN",["📊 Обзор","📦 Товары","🗂 Категории","🎮 Игры","🧩 Поля заказа","🖼 Баннеры","🧾 Заказы","🎟 Промокоды","⚙️ Настройки","💬 Поддержка","📜 Журнал действий","🔒 Выйти"]);
  if(i<0)return;
  try{if(i===0)await dashboard();if(i===1)await productsMenu();if(i===2)await categoriesMenu();if(i===3)await gamesMenu();if(i===4)await productFieldsMenu();if(i===5)await bannersMenu();if(i===6)await ordersMenu();if(i===7)await promosMenu();if(i===8)await settingsMenu();if(i===9)await supportMenu();if(i===10)await auditMenu();if(i===11){await logout();return;}}
  catch(e){await message("Ошибка",String(e.message||e));}
 }
}
await main();
Script.complete();
