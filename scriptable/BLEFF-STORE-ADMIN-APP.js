// BLEFF STORE ADMIN — fullscreen Scriptable app
// Keeps the existing secure auth flow and Keychain token names.
// No service-role key, bot token, TOTP seed, or server secret is exposed to the WebView.

const BASE = "https://inejzjeefefmjgayjpeq.supabase.co/functions/v1";
const AUTH_URL = BASE + "/admin-auth";
const API_URL = BASE + "/admin-api";
const ACCESS_KEY = "bleff_admin_access_v1";
const REFRESH_KEY = "bleff_admin_refresh_v1";

function saveTokens(data){
  const access=String(data&&data.accessToken||"");
  const refresh=String(data&&data.refreshToken||"");
  if(access.split(".").length!==3||refresh.length<30)throw new Error("Сервер вернул некорректную сессию. Токены не сохранены.");
  Keychain.set(ACCESS_KEY,access);
  Keychain.set(REFRESH_KEY,refresh);
}
function clearTokens(){if(Keychain.contains(ACCESS_KEY))Keychain.remove(ACCESS_KEY);if(Keychain.contains(REFRESH_KEY))Keychain.remove(REFRESH_KEY);}
async function post(url,body,bearer){
  const req=new Request(url);req.method="POST";req.timeoutInterval=30;
  req.headers={"Content-Type":"application/json",...(bearer?{"Authorization":"Bearer "+String(bearer)}:{})};
  req.body=JSON.stringify(body);const raw=await req.loadString();let json;
  try{json=JSON.parse(raw);}catch{throw new Error("Сервер вернул некорректный ответ.");}
  const status=req.response?req.response.statusCode:0;
  if(status<200||status>=300)throw new Error(json.error||("HTTP "+status));
  return json;
}
async function refreshSession(){
  const refresh=Keychain.contains(REFRESH_KEY)?Keychain.get(REFRESH_KEY):"";
  if(!refresh)return false;
  try{saveTokens(await post(AUTH_URL,{action:"refresh",refreshToken:refresh}));return true;}
  catch(e){clearTokens();return false;}
}
async function adminApi(action,payload){
  const access=Keychain.contains(ACCESS_KEY)?String(Keychain.get(ACCESS_KEY)||""):"";
  if(access.split(".").length!==3){
    if(!(await refreshSession()))throw new Error("Сессия отсутствует или повреждена. Войди заново.");
  }
  const currentAccess=Keychain.contains(ACCESS_KEY)?String(Keychain.get(ACCESS_KEY)||""):"";
  try{return (await post(API_URL,{action,payload:payload||{}},currentAccess)).data;}
  catch(e){
    const msg=String(e.message||e);
    if(msg.includes("access_token")||msg.includes("session_revoked")){
      if(!(await refreshSession()))throw e;
      return (await post(API_URL,{action,payload:payload||{}},Keychain.get(ACCESS_KEY))).data;
    }
    throw e;
  }
}
const html = `<!doctype html>
<html lang="ru"><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#070a12"><title>BLEFF STORE ADMIN</title>
<style>
:root{color-scheme:dark;--bg:#070a12;--panel:#101725;--panel2:#151f30;--line:#24334a;--blue:#2787ff;--cyan:#51c9ff;--muted:#8392a8;--white:#f5f8ff;--green:#32d69a;--red:#ff647c}
*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:var(--bg);color:var(--white);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display",sans-serif}body{background:radial-gradient(ellipse at 90% -5%,#123b70 0,transparent 36%),radial-gradient(ellipse at 0% 90%,#071c36 0,transparent 35%),var(--bg);padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}
button,input,textarea,select{font:inherit}button{border:0;color:inherit;cursor:pointer}.app{max-width:760px;margin:auto;padding:18px 17px 30px}.top{display:flex;align-items:center;justify-content:space-between;margin-bottom:25px}.brand{display:flex;align-items:center;gap:11px}.logo{width:42px;height:42px;border-radius:14px;background:linear-gradient(145deg,#35a2ff,#1550ca);display:grid;place-items:center;font-size:21px;font-weight:900;box-shadow:0 8px 30px #1478ff55}.brand b{font-size:15px;letter-spacing:1.6px}.brand small{display:block;color:var(--muted);font-size:10px;letter-spacing:2px;margin-top:3px}.pill{font-size:11px;color:#8dbfff;border:1px solid #28558c;background:#102441;border-radius:30px;padding:8px 11px}
.login{min-height:86vh;display:flex;align-items:center;justify-content:center}.loginbox{width:100%;max-width:430px;border:1px solid #263d5d;background:linear-gradient(155deg,#14243aee,#0c1320f5);border-radius:30px;padding:28px 23px;box-shadow:0 25px 90px #0009,0 0 55px #167dff1c}.loginlogo{width:66px;height:66px;border-radius:22px;background:linear-gradient(145deg,#35a2ff,#1452c7);display:grid;place-items:center;font-size:31px;margin-bottom:25px;box-shadow:0 12px 35px #1478ff55}.eyebrow{font-size:10px;letter-spacing:2.4px;color:#75b9ff;font-weight:800}.login h1{font-size:30px;line-height:1.05;margin:10px 0}.sub{color:var(--muted);line-height:1.55;font-size:13px;margin:12px 0 25px}.fieldlabel{font-size:11px;color:#9eacc1;font-weight:700;letter-spacing:.7px;display:block;margin:14px 0 8px}.input{width:100%;border:1px solid #2a3c55;border-radius:14px;background:#080f1b;color:white;padding:15px 14px;outline:none}.input:focus{border-color:#328fff;box-shadow:0 0 0 3px #2684ff20}.code{font-size:25px;letter-spacing:9px;text-align:center;font-weight:800}.primary{width:100%;border-radius:15px;padding:16px;background:linear-gradient(100deg,#1673ed,#269dff);font-weight:800;box-shadow:0 10px 28px #1478ff40;margin-top:18px}.primary:disabled{opacity:.5}.hint{color:#71839c;font-size:11px;text-align:center;margin-top:18px}
.header{margin-bottom:20px}.hello{font-size:26px;font-weight:850;letter-spacing:-.7px}.muted{color:var(--muted)}.headerline{display:flex;justify-content:space-between;align-items:center;margin-top:7px}.sectiontitle{font-size:18px;font-weight:800;margin:25px 0 13px}.stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.stat{padding:16px;border:1px solid var(--line);border-radius:19px;background:linear-gradient(145deg,#142238,#0e1624)}.stat small{color:#91a2ba;font-size:11px}.stat strong{display:block;font-size:25px;margin-top:9px;letter-spacing:-.5px}.stat em{font-style:normal;color:#6db9ff;font-size:10px}.menu{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.tile{min-height:105px;text-align:left;padding:15px;border:1px solid var(--line);border-radius:19px;background:linear-gradient(145deg,#16253a,#0d1522);transition:.15s}.tile:active{transform:scale(.98)}.tile .ico{font-size:23px;margin-bottom:12px}.tile b{display:block;font-size:13px}.tile small{display:block;color:var(--muted);font-size:10px;margin-top:5px}.list{display:flex;flex-direction:column;gap:9px}.item{display:flex;align-items:center;gap:12px;padding:14px;border:1px solid var(--line);border-radius:16px;background:#111b2a}.itemmain{flex:1;min-width:0}.item b{display:block;font-size:13px;overflow-wrap:anywhere}.item small{display:block;color:var(--muted);font-size:10px;margin-top:5px}.tag{font-size:10px;color:#9ccaff;background:#132b49;border:1px solid #254b76;border-radius:20px;padding:6px 8px;white-space:nowrap}.fab{position:fixed;right:20px;bottom:calc(22px + env(safe-area-inset-bottom));width:58px;height:58px;border-radius:20px;background:linear-gradient(145deg,#258dff,#1455c7);font-size:29px;box-shadow:0 12px 35px #167bff66}.bar{display:flex;align-items:center;gap:10px;margin:5px 0 19px}.back{background:#15243a;border:1px solid #2a405d;border-radius:12px;padding:10px 13px}.bar h2{font-size:20px;margin:0}.ghost{background:#172438;border:1px solid #2b3d56;border-radius:12px;padding:10px 12px;font-size:12px}.delete-zone{margin-top:22px;padding:15px;border:1px solid #55313e;background:linear-gradient(145deg,#241923,#171b29);border-radius:18px}.delete-zone>div{display:flex;flex-direction:column;gap:5px;margin-bottom:13px}.delete-zone b{font-size:13px;color:#ffdce1}.delete-zone small{font-size:11px;line-height:1.45;color:#b99ca4}.delete-product-btn{width:100%;display:flex;align-items:center;justify-content:center;gap:9px;padding:14px 16px;border-radius:13px;background:linear-gradient(100deg,#a92e49,#e34c62);border:1px solid #ff8291;color:white;font-size:14px;font-weight:800;box-shadow:0 7px 20px #d83c552e}.delete-product-btn:active{transform:scale(.985);opacity:.9}.delete-product-btn:disabled{opacity:.55}.danger{color:#ff8795}.empty{border:1px dashed #34465f;border-radius:18px;padding:30px 18px;text-align:center;color:var(--muted);font-size:13px}.modal{position:fixed;inset:0;background:#02050bdc;backdrop-filter:blur(12px);display:flex;align-items:flex-end;justify-content:center;padding:12px;z-index:5}.sheet{width:100%;max-width:620px;max-height:88vh;overflow:auto;background:#111c2c;border:1px solid #30445f;border-radius:25px;padding:20px}.sheet h3{margin:0 0 15px;font-size:19px}.actions{display:flex;gap:9px;margin-top:18px}.actions button{flex:1;border-radius:13px;padding:13px;background:#1a2b42}.actions .save{background:linear-gradient(100deg,#1673ed,#269dff);font-weight:800}.toast{position:fixed;top:calc(12px + env(safe-area-inset-top));left:16px;right:16px;z-index:10;padding:13px 15px;background:#183453;border:1px solid #3978b6;border-radius:14px;font-size:13px;box-shadow:0 10px 35px #0008}.hidden{display:none!important}.row{display:flex;gap:8px;align-items:center}.row>*{flex:1}
@media(min-width:600px){.menu{grid-template-columns:repeat(3,minmax(0,1fr))}.stats{grid-template-columns:repeat(3,minmax(0,1fr))}.app{padding-top:28px}}
</style></head><body><main id="root"></main><div id="modal"></div><div id="toast" class="toast hidden"></div>
<script>
const root=document.getElementById('root'),modal=document.getElementById('modal');
let page='login',busy=false,data={},current=[];
function bridge(action,payload={}){return new Promise((resolve,reject)=>{const id='r'+Date.now()+Math.random().toString(16).slice(2);window.__pending=window.__pending||{};window.__pending[id]={resolve,reject};location.href='bleffadmin://bridge?d='+encodeURIComponent(JSON.stringify({id,action,payload}));});}
window.__bridgeResult=(id,ok,result)=>{const p=window.__pending&&window.__pending[id];if(!p)return;delete window.__pending[id];ok?p.resolve(result):p.reject(new Error(result||'Ошибка запроса'));};
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function toast(s){const t=document.getElementById('toast');t.textContent=s;t.classList.remove('hidden');setTimeout(()=>t.classList.add('hidden'),2600);}
function money(v){return Number(v||0).toLocaleString('ru-RU')+' ⭐';}
const labels={pending_review:'На проверке',active:'Активен',paused:'Пауза',draft:'Черновик',awaiting_payment:'Ожидает оплату',paid:'Оплачен',processing:'В обработке',completed:'Выполнен',cancelled:'Отменён',failed:'Ошибка',refunded:'Возврат',open:'Открыто',in_progress:'В работе',answered:'Отвечено',closed:'Закрыто'};
function status(s){return labels[s]||s||'—';}
function shell(content){root.innerHTML='<div class="app"><div class="top"><div class="brand"><div class="logo">B</div><div><b>BLEFF STORE</b><small>ADMIN CONTROL</small></div></div><span class="pill">● SECURE</span></div>'+content+'</div>';}
function loginView(){page='login';shell('<section class="login"><div class="loginbox"><div class="loginlogo">B</div><div class="eyebrow">PRIVATE ADMIN ACCESS</div><h1>С возвращением</h1><p class="sub">Вход в панель управления BLEFF STORE. Подтверди личность одноразовым кодом из приложения-аутентификатора.</p><form id="loginForm"><label class="fieldlabel">КОД АУТЕНТИФИКАТОРА</label><input id="totp" class="input code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" required><button class="primary" id="loginBtn">Войти в панель <span>→</span></button></form><div class="hint">ЗАЩИЩЁННАЯ СЕССИЯ · BLEFF STORE</div></div></section>');document.getElementById('loginForm').onsubmit=async e=>{e.preventDefault();const code=document.getElementById('totp').value.trim();if(!/^\\d{6}$/.test(code)){toast('Нужен 6-значный код');return;}const b=document.getElementById('loginBtn');b.disabled=true;b.textContent='Проверяем…';try{await bridge('login',{code});await loadDashboard();}catch(err){toast(err.message);b.disabled=false;b.textContent='Войти в панель →';}};}
function homeView(){page='home';const d=data.dashboard||{};shell('<div class="header"><div class="hello">Панель управления</div><div class="headerline"><span class="muted" style="font-size:12px">Добро пожаловать в BLEFF STORE</span><button class="ghost" onclick="logout()">Выйти ↗</button></div></div><div class="stats">'+stat('Заказы',d.orders_total||0,'Всего')+stat('Ожидают оплаты',d.orders_waiting||0,'Нужно проверить')+stat('В обработке',d.orders_processing||0,'Активные')+stat('Выполнено',d.orders_completed||0,'Завершённые')+stat('Активные товары',d.products_active||0,'Каталог')+stat('Оборот за месяц',money(d.revenue_stars||0),'Telegram Stars')+'</div><div class="sectiontitle">Управление магазином</div><div class="menu">'+tile('📦','Товары','Цены и публикация','products')+tile('🗂️','Категории','Разделы каталога','categories')+tile('🎮','Игры','Игровые продукты','games')+tile('🧩','Поля заказа','Данные покупателя','fields')+tile('🖼️','Баннеры','Главная витрина','banners')+tile('🧾','Заказы','Статусы и оплата','orders')+tile('🎟️','Промокоды','Скидки магазина','promos')+tile('⚙️','Настройки','Параметры магазина','settings')+tile('📊','Наценка по играм','Процент прибыли для каждой игры','markup')+tile('💬','Поддержка','Обращения клиентов','support')+tile('🛡️','Журнал','История действий','audit')+tile('❔','Справка','Что где находится','help')+'</div>');}
async function markupView(){
  page='markup';
  try{
    const games=await bridge('api',{action:'games.list'});
    const settings=await bridge('api',{action:'settings.list'});
    data.games=games||[];
    const row=(settings||[]).find(x=>x.key==='game_markup_percent');
    const rateRow=(settings||[]).find(x=>x.key==='star_value_rub');
    data.starValueRub=rateRow?Number(rateRow.value):1.0839;
    let saved={};
    try{saved=row&&row.value&&typeof row.value==='object'?row.value:{};}catch(e){saved={};}
    data.gameMarkup=saved;
    const items=data.games.map(g=>{
      const v=Object.prototype.hasOwnProperty.call(saved,g.id)?saved[g.id]:20;
      return '<div class="item"><div class="itemmain"><b>'+esc(g.name)+'</b><small>Наценка к закупочной цене</small></div><div style="width:104px;flex:0 0 104px"><input class="input" type="number" min="0" max="100" step="1" id="markup_'+esc(g.id)+'" value="'+esc(v)+'" style="padding:11px 8px;text-align:center" aria-label="Наценка '+esc(g.name)+' в процентах"></div><b style="font-size:12px">%</b></div>';
    }).join('');
    shell('<div class="bar"><button class="back" onclick="homeView()">‹</button><h2>📊 Наценка по играм</h2></div><p class="sub">Укажи наценку отдельно для каждой игры. При заполненной закупочной цене в рублях цена в Stars будет рассчитываться автоматически.</p><div class="list">'+(items||'<div class="empty">Сначала добавь игры в разделе «Игры».</div>')+'</div><label class="fieldlabel">РАСЧЁТНЫЙ ЭКВИВАЛЕНТ 1 ⭐ В РУБЛЯХ</label><input class="input" id="starValueRub" type="number" min="0.01" max="100000" step="0.0001" value="'+esc(data.starValueRub)+'"><div class="hint">Укажи фактическую сумму в рублях, которую магазин получает за 1 ⭐. Сейчас используется ориентир 1,0839 ₽. Это значение нужно обновлять вручную.</div><button class="primary" onclick="saveGameMarkup()">Сохранить наценки и курс</button><div class="hint">По умолчанию для каждой игры используется 20%. Допустимый диапазон: 0–100%.</div>');
  }catch(e){toast('Не удалось загрузить наценки: '+e.message);}
}
async function saveGameMarkup(){
  try{
    const values={};
    for(const g of (data.games||[])){
      const el=document.getElementById('markup_'+g.id);
      const n=Number(el&&el.value);
      if(!Number.isFinite(n)||n<0||n>100){toast('Для '+g.name+' укажи процент от 0 до 100');return;}
      values[g.id]=n;
    }
    const rate=Number(document.getElementById('starValueRub').value);
    if(!Number.isFinite(rate)||rate<=0||rate>100000){toast('Укажи корректный курс рублей за 1 ⭐');return;}
    await bridge('api',{action:'settings.save',payload:{key:'game_markup_percent',value:values,description:'Наценка в процентах отдельно для каждой игры; значение по умолчанию 20%'}});
    await bridge('api',{action:'settings.save',payload:{key:'star_value_rub',value:rate,description:'Расчётный эквивалент 1 Telegram Star в рублях; обновлять вручную по фактической выплате/расходам'}});
    data.gameMarkup=values;data.starValueRub=rate;
    toast('Наценки по играм сохранены');
  }catch(e){toast('Не удалось сохранить: '+e.message);}
}
function helpView(){page='help';const sections=[
['📦','Товары','Главное место для создания и управления тем, что покупают клиенты. Здесь задаёшь название, игру, внутриигровую категорию, цену в Telegram Stars, описание и изображение.','Создать или изменить товар → Товары. Для начала оставляй статус «Черновик» или «Пауза». Публиковать можно только после проверки поставщика и способа передачи.'],
['🗂️','Категории','Верхний уровень каталога — большие разделы магазина, например игровые направления. Это не то же самое, что категория товара внутри конкретной игры.','Менять структуру главного каталога → Категории. Внутриигровые подкатегории выбираются в карточке товара после выбора игры.'],
['🎮','Игры','Список игр, привязанных к разделам магазина. У игры есть издатель и региональные условия.','Добавить или исправить игру → Игры. Не меняй привязку категории без понимания: она определяет, в каком разделе магазина будет отображаться игра.'],
['🧩','Поля заказа','Дополнительные данные, которые покупатель должен указать при оформлении конкретного товара: например игровой ID, сервер или электронную почту — если это действительно требуется для доставки.','Открой Поля заказа → выбери товар → добавь поле. Укажи ключ, подпись, тип, варианты для списка и отметь обязательность. Не запрашивай пароль от игрового аккаунта или другие секреты.'],
['🖼️','Баннеры','Изображения и переходы на главной витрине Mini App.','Создать баннер → Баннеры. Заголовок и изображение задают внешний вид; ссылка определяет, куда попадёт пользователь. «Опубликован» включает показ.'],
['🧾','Заказы','Все оформленные заказы. Здесь смотришь состав, сумму в Stars и текущий статус.','Открой заказ, проверь оплату и детали. После подтверждённой оплаты переводи его в «В обработке», а после фактического выполнения — в «Выполнен». Не отмечай выполненным заранее.'],
['🎟️','Промокоды','Создание скидочных кодов: процентных или фиксированных в Stars, с лимитом использований.','Создай уникальный код, выбери тип скидки, размер и лимит. Отключай промокод переключением «Активен», если акция закончилась.'],
['⚙️','Настройки','Системные параметры магазина в формате JSON. Это технический раздел.','Меняй только параметры, назначение и формат которых точно известны. Ошибочный JSON или неизвестное значение могут повлиять на работу магазина.'],
['📊','Наценка по играм','Отдельный процент наценки для каждой игры и рублёвый эквивалент одной Stars.','Укажи процент рядом с каждой игрой и значение рублей за 1 ⭐. При сохранении товара с закупочной ценой в рублях сервер рассчитает цену в Stars. Старые товары пересчитываются только при повторном сохранении их карточки.'],
['💬','Поддержка','Входящие обращения покупателей. Можно менять статус обращения: открыто, в работе, отвечено или закрыто.','Открой обращение, прочитай сообщение и обнови статус по фактическому этапу ответа. Сам ответ покупателю из этой панели пока не отправляется.'],
['🛡️','Журнал','История административных действий и изменений. Помогает понять, что и когда менялось.','Используй для проверки действий и поиска причин изменений. Записи журнала предназначены для просмотра.']
];shell('<div class="bar"><button class="back" onclick="homeView()">‹</button><h2>❔ Справка и навигация</h2></div><p class="sub">Короткий путеводитель по каждому разделу панели BLEFF STORE.</p><div class="list">'+sections.map(x=>'<div class="item" style="align-items:flex-start"><div class="itemmain"><b>'+x[0]+' '+x[1]+'</b><small style="font-size:12px;line-height:1.55;white-space:normal;color:#d4dfef">'+x[2]+'</small><small style="font-size:11px;line-height:1.55;white-space:normal;margin-top:8px;color:#75b9ff">'+x[3]+'</small></div></div>').join('')+'</div><div class="sectiontitle">Безопасный порядок работы</div><div class="empty" style="text-align:left;line-height:1.65">1. Создай игру и проверь её раздел каталога.<br>2. Создай товар, выбери игру и её подкатегорию.<br>3. Добавь только необходимые поля оформления.<br>4. Проверь цену, регион и подтверждение поставщика.<br>5. Только после проверки включай публикацию.<br>6. Следи за заказами и отмечай выполнение только после реальной передачи товара.</div><div class="sectiontitle">Что означают статусы</div><div class="empty" style="text-align:left;line-height:1.65"><b>Черновик</b> — товар готовится и не должен показываться покупателям.<br><b>На проверке</b> — требуется проверка.<br><b>Активен</b> — опубликован, доступен в каталоге.<br><b>Пауза</b> — временно отключён.<br><b>Ожидает оплату</b> — платёж ещё не подтверждён.<br><b>Оплачен</b> — оплата подтверждена.<br><b>В обработке</b> — заказ выполняется.<br><b>Выполнен</b> — товар реально передан покупателю.</div>');}
function stat(t,v,s){return '<div class="stat"><small>'+t+'</small><strong>'+esc(v)+'</strong><em>'+s+'</em></div>';}
function tile(i,t,s,p){return '<button class="tile" onclick="openPage(\\''+p+'\\')"><div class="ico">'+i+'</div><b>'+t+'</b><small>'+s+'</small></button>';}
const configs={
 categories:{title:'Категории',action:'categories.list',save:'categories.save',icon:'🗂️',fields:[['name','Название'],['slug','Slug'],['description','Описание'],['icon','Иконка'],['sort_order','Порядок','number'],['status','Статус','select','pending_review,active,paused']]},
 games:{title:'Игры',action:'games.list',save:'games.save',icon:'🎮',fields:[['name','Название игры'],['category_id','Категория','category'],['publisher','Издатель'],['region_notes','Региональные условия'],['status','Статус','select','pending_review,active,paused']]},
 products:{title:'Товары',action:'products.list',save:'products.save',icon:'📦',fields:[['name','Название'],['slug','Slug'],['game_id','Игра','game'],['game_product_category_id','Категория товара','product_category'],['supplier_cost_rub','Закупочная цена, ₽','number'],['price_stars','Цена продажи, ⭐','number'],['description','Описание','textarea'],['image_url','URL изображения'],['region_restrictions','Региональные ограничения'],['supplier_verified','Поставщик проверен','boolean'],['status','Статус','select','draft,paused,active']]},
 banners:{title:'Баннеры',action:'banners.list',save:'banners.save',icon:'🖼️',fields:[['title','Заголовок'],['subtitle','Подзаголовок'],['image_url','URL изображения'],['target_url','Ссылка перехода'],['is_active','Опубликован','boolean'],['sort_order','Порядок','number']]},
 promos:{title:'Промокоды',action:'promos.list',save:'promos.save',icon:'🎟️',fields:[['code','Промокод'],['discount_type','Тип скидки','select','percent,fixed_stars'],['discount_value','Размер скидки','number'],['max_uses','Лимит использований','number'],['is_active','Активен','boolean']]},
 settings:{title:'Настройки',action:'settings.list',save:'settings.save',icon:'⚙️',fields:[['key','Ключ'],['value','Значение JSON','json'],['description','Описание']]},
 support:{title:'Поддержка',action:'support.list',icon:'💬'},
 audit:{title:'Журнал действий',action:'audit.list',icon:'🛡️'}
};
function itemLabel(x,p){if(p==='orders')return x.order_number||'Заказ';return x.name||x.title||x.code||x.key||x.subject||x.label||('Запись '+(x.id||''));}
function orderSummary(x){const first=(x.items||[])[0]||{};const game=first.product_snapshot&&first.product_snapshot.game_name||'Игра';const product=(x.items||[]).map(a=>(a.product_name_snapshot||'Товар')+' × '+(a.quantity||1)).join(', ');return [game,product,x.paid_at?'оплачен':'создан '+(x.created_at||'')].filter(Boolean).join(' · ');}
async function openPage(p){page=p;if(p==='help'){helpView();return;}if(p==='markup'){await markupView();return;}try{if(p==='fields'){await loadProductsForFields();return;}if(p==='orders'){const a=await bridge('api',{action:'orders.list'});renderList('orders',a||[]);return;}const c=configs[p];const a=await bridge('api',{action:c.action});data[p]=a||[];if(p==='products'||p==='games'){data.categories=await bridge('api',{action:'categories.list'});data.games=await bridge('api',{action:'games.list'});if(p==='products')data.productCategories=await bridge('api',{action:'product_categories.list'});}renderList(p,data[p]);}catch(e){toast(e.message);}}
function renderList(p,arr){current=arr;const c=p==='orders'?{title:'Заказы',icon:'🧾'}:configs[p];let html='<div class="bar"><button class="back" onclick="homeView()">‹</button><h2>'+c.icon+' '+c.title+'</h2></div>';if(!arr.length)html+='<div class="empty">Пока здесь пусто</div>';else html+='<div class="list">'+arr.map((x,i)=>'<button class="item" onclick="selectItem(\\''+p+'\\','+i+')"><div class="itemmain"><b>'+esc(itemLabel(x,p))+'</b><small>'+esc(p==='orders'?orderSummary(x):p==='products'?((x.game_name||'Игра не выбрана')+' · '+(x.product_category_name||'Категория не выбрана')):(x.description||x.category_name||x.publisher||x.created_at||x.field_key||'Нажми, чтобы открыть'))+'</small></div><span class="tag">'+esc(p==='products'?money(x.price_stars):status(x.status||((x.is_active!==undefined)?(x.is_active?'active':'paused'):'')))+'</span></button>').join('')+'</div>';if(['categories','games','products','banners','promos','settings'].includes(p))html+='<button class="fab" onclick="editItem(\\''+p+'\\',null)">＋</button>';shell(html);}
async function loadProductsForFields(){try{const a=await bridge('api',{action:'products.list'});data.products=a||[];const h='<div class="bar"><button class="back" onclick="homeView()">‹</button><h2>🧩 Поля заказа</h2></div><div class="list">'+data.products.map((p,i)=>'<button class="item" onclick="showFields('+i+')"><div class="itemmain"><b>'+esc(p.name)+'</b><small>Настроить поля оформления</small></div><span class="tag">Открыть →</span></button>').join('')+'</div>';shell(h);}catch(e){toast(e.message);}}
async function showFields(i){const p=data.products[i];try{const a=await bridge('api',{action:'product_fields.list',payload:{product_id:p.id}});data.fields=a||[];current=[p,data.fields];let h='<div class="bar"><button class="back" onclick="openPage(\\'fields\\')">‹</button><h2>'+esc(p.name)+'</h2></div><div class="sectiontitle">Поля оформления</div>';h+=data.fields.length?'<div class="list">'+data.fields.map((f,j)=>'<button class="item" onclick="editField('+i+','+j+')"><div class="itemmain"><b>'+esc(f.label)+'</b><small>'+esc(f.field_key)+' · '+esc(f.field_type)+'</small></div><span class="tag">'+(f.is_required?'Обязательно':'Необязательно')+'</span></button>').join('')+'</div>':'<div class="empty">Для этого товара поля ещё не добавлены</div>';h+='<button class="primary" onclick="editField('+i+',null)">＋ Добавить поле</button>';shell(h);}catch(e){toast(e.message);}}
function field(name,label,type='',extra=''){const v=name==='image_url'?'<div class="row"><input class="input" name="'+name+'" type="url" placeholder="https://..."><button type="button" class="ghost" style="flex:0 0 auto" onclick="uploadProductImage()">📷 Загрузить</button></div><div class="hint" style="text-align:left;margin-top:7px">Выбери изображение из галереи iPhone или вставь URL вручную</div>':(name==='category_id'||name==='game_id'||name==='game_product_category_id')?'<select class="input" name="'+name+'" data-kind="'+type+'" '+(type==='product_category'?'required':'')+'></select>':type==='boolean'?'<select class="input" name="'+name+'"><option value="true">Да</option><option value="false">Нет</option></select>':type==='select'?'<select class="input" name="'+name+'">'+extra.split(',').map(x=>'<option value="'+x+'">'+x+'</option>').join('')+'</select>':type==='textarea'||type==='json'?'<textarea class="input" name="'+name+'" rows="3"></textarea>':'<input class="input" name="'+name+'" '+(type==='number'?'type="number" step="0.01"':'type="text"')+'>';return '<label class="fieldlabel">'+label+'</label>'+v;}
async function uploadProductImage(){const btn=Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Загрузить'));if(btn){btn.disabled=true;btn.textContent='Загружаем…';}try{const url=await bridge('upload_product_image');const el=document.querySelector('#editForm [name="image_url"]');if(!el)throw new Error('Поле изображения не найдено');el.value=url;toast('Изображение загружено');}catch(e){toast('Не удалось загрузить: '+String(e.message||e));}finally{if(btn){btn.disabled=false;btn.textContent='📷 Загрузить';}}}
window.uploadProductImage=uploadProductImage;
function populateProductCategories(form,gameId,selected){const el=form.elements.game_product_category_id;if(!el)return;const rows=(data.productCategories||[]).filter(o=>o.game_id===gameId&&o.status==='active');el.innerHTML='<option value="">Выбери категорию товара</option>'+rows.map(o=>'<option value="'+o.id+'">'+esc(o.name)+'</option>').join('');el.value=rows.some(o=>o.id===selected)?selected:'';el.disabled=!gameId||!rows.length;}
function editItem(p,x){const c=configs[p];let body='';c.fields.forEach(f=>body+=field(f[0],f[1],f[2]||'',f[3]||''));modal.innerHTML='<div class="modal"><div class="sheet"><h3>'+(x?'Изменить':'Новая запись')+' · '+c.title+'</h3><form id="editForm">'+body+''+(x&&p==='products'?'<div class="delete-zone"><div><b>Удаление товара</b><small>Товар исчезнет из каталога. История заказов сохранится.</small></div><button type="button" class="delete-product-btn" data-product-id="'+x.id+'" onclick="window.archiveProduct(this.dataset.productId)"><span>Удалить товар</span><span aria-hidden="true">⌫</span></button></div>':'')+'<div class="actions"><button type="button" onclick="closeModal()">Отмена</button><button class="save">Сохранить</button></div></form></div></div>';const form=document.getElementById('editForm');c.fields.forEach(f=>{const el=form.elements[f[0]];if(!el)return;let val=x?x[f[0]]:'';if(f[2]==='json')val=JSON.stringify(val??{});if(f[2]==='boolean')val=String(!!val);el.value=val??'';if(f[2]==='category'){el.innerHTML=(data.categories||[]).map(o=>'<option value="'+o.id+'">'+esc(o.name)+'</option>').join('');el.value=val||'';}if(f[2]==='game'){el.innerHTML='<option value="">Выбери игру</option>'+(data.games||[]).map(o=>'<option value="'+o.id+'">'+esc(o.name)+'</option>').join('');let gameId=val||((x&&data.games||[]).find(o=>o.category_id===x.category_id)||{}).id||'';el.value=gameId;if(p==='products'){populateProductCategories(form,gameId,x?x.game_product_category_id:'');el.addEventListener('change',()=>populateProductCategories(form,el.value,''));}}});if(p==='products'){const costEl=form.elements.supplier_cost_rub,priceEl=form.elements.price_stars;if(costEl&&priceEl){const syncPriceMode=()=>{const automatic=costEl.value.trim()!=='';priceEl.disabled=automatic;priceEl.placeholder=automatic?'Рассчитается автоматически':'Введи цену вручную';if(automatic)priceEl.value='';};costEl.addEventListener('input',syncPriceMode);syncPriceMode();const note=document.createElement('p');note.className='hint';note.style.textAlign='left';note.textContent='Если указать закупочную цену в рублях, цена в Stars будет рассчитана сервером по наценке выбранной игры и курсу из раздела «Наценка по играм». Если закупочная цена пустая — можно задать цену вручную.';form.insertBefore(note,form.querySelector('.actions'));}}form.onsubmit=async e=>{e.preventDefault();const payload={id:x?x.id:null};for(const f of c.fields){let v=form.elements[f[0]].value;if(f[2]==='number')v=v===''?null:Number(v);if(f[2]==='boolean')v=v==='true';if(f[2]==='json'){try{v=JSON.parse(v||'{}')}catch{toast('Некорректный JSON');return;}}if(v==='')v=null;payload[f[0]]=v;}if(p==='products'){const game=(data.games||[]).find(o=>o.id===payload.game_id);if(!game){toast('Сначала выбери игру');return;}if(!payload.game_product_category_id){toast('Выбери категорию товара');return;}if(payload.supplier_cost_rub!==null&&payload.supplier_cost_rub!==undefined){if(payload.supplier_cost_rub<=0){toast('Закупочная цена должна быть больше нуля');return;}payload.price_stars=null;}payload.category_id=game.category_id;payload.delivery_method='manual';payload.compare_at_stars=x?x.compare_at_stars:null;payload.is_featured=x?x.is_featured:false;payload.sort_order=x?x.sort_order:0;payload.metadata=x?x.metadata:{};if(payload.status==='active'&&!payload.supplier_verified){toast('Для публикации нужна проверка поставщика');return;}}try{await bridge('api',{action:c.save,payload});closeModal();toast('Сохранено');openPage(p);}catch(err){toast(err.message);}};}
function editField(pi,fi){const p=data.products[pi],x=fi===null?null:data.fields[fi];const fs=[['field_key','Ключ поля'],['label','Подпись'],['placeholder','Подсказка'],['field_type','Тип','select','text,number,email,select'],['is_required','Обязательное','boolean'],['options','Варианты JSON','json'],['sort_order','Порядок','number']];let body=fs.map(f=>field(...f)).join('');modal.innerHTML='<div class="modal"><div class="sheet"><h3>'+(x?'Изменить поле':'Новое поле')+'</h3><form id="fieldForm">'+body+'<div class="actions"><button type="button" onclick="closeModal()">Отмена</button><button class="save">Сохранить</button></div></form></div></div>';const form=document.getElementById('fieldForm');fs.forEach(f=>{let el=form.elements[f[0]],v=x?x[f[0]]:(f[0]==='is_required'?true:f[0]==='field_type'?'text':f[0]==='options'?[]:'');if(f[2]==='json')v=JSON.stringify(v??[]);if(f[2]==='boolean')v=String(!!v);el.value=v??'';});form.onsubmit=async e=>{e.preventDefault();const payload={id:x?x.id:null,product_id:p.id};fs.forEach(f=>{let v=form.elements[f[0]].value;if(f[2]==='json'){try{v=JSON.parse(v||'[]')}catch{toast('Проверь JSON');return;}}if(f[2]==='boolean')v=v==='true';if(f[2]==='number')v=Number(v||0);payload[f[0]]=v;});try{await bridge('api',{action:'product_fields.save',payload});closeModal();toast('Поле сохранено');showFields(pi);}catch(err){toast(err.message);}};}
async function archiveProduct(id){if(!id){toast('Не найден ID товара');return;}const btn=document.querySelector('.delete-product-btn');if(btn){btn.disabled=true;btn.textContent='Удаляем…';}try{await bridge('api',{action:'products.delete',payload:{id:id}});closeModal();toast('Товар удалён из каталога');await openPage('products');}catch(e){if(btn){btn.disabled=false;btn.innerHTML='<span>Удалить товар</span><span aria-hidden="true">⌫</span>';}toast('Не удалось удалить: '+String(e.message||e));}}window.archiveProduct=archiveProduct;
function closeModal(){modal.innerHTML='';}
async function selectItem(p,i){const x=current[i];if(p==='orders'){const items=(x.items||[]).map(a=>esc(a.product_name_snapshot)+' × '+esc(a.quantity)).join('<br>');const fieldLabels={supercell_id_email:'Email Supercell ID',player_id:'Игровой ID',player_uid:'UID игрока',user_id:'User ID',zone_id:'Zone ID',server:'Сервер',telegram_username:'Telegram username'};const playerFields=Object.entries(x.customer_fields||{}).map(([k,v])=>'<b>'+esc(fieldLabels[k]||k)+'</b>: '+esc(v)).join('<br>')||'Не требуются';const pay=x.payment||{};let opts=[];if(x.status==='paid')opts=['processing','completed'];if(x.status==='processing')opts=['completed'];if(x.status==='awaiting_payment')opts=['cancelled','failed'];const game=(x.items||[])[0]?.product_snapshot?.game_name||'—';modal.innerHTML='<div class="modal"><div class="sheet"><h3>Заказ #'+esc(x.order_number)+'</h3><p class="sub"><b>Игра:</b> '+esc(game)+'<br><b>Товар:</b><br>'+items+'<br><br><b>Данные для пополнения:</b><br>'+playerFields+'<br><br><b>Оплата:</b> '+esc(status(pay.status||'—'))+' · '+money(pay.amount_stars||x.total_stars)+'<br><b>Оплачен:</b> '+esc(pay.paid_at||x.paid_at||'—')+'<br><b>Статус заказа:</b> '+esc(status(x.status))+'<br><b>Создан:</b> '+esc(x.created_at||'—')+'</p><div class="actions">'+opts.map(s=>'<button onclick="changeOrder(\\''+x.id+'\\',\\''+s+'\\')">'+(s==='completed'?'Подтвердить пополнение':status(s))+'</button>').join('')+'<button onclick="closeModal()">Закрыть</button></div></div></div>';return;}if(p==='support'){modal.innerHTML='<div class="modal"><div class="sheet"><h3>'+esc(x.subject)+'</h3><p>'+esc(x.message)+'</p><p class="muted">'+esc(x.status)+'</p><div class="actions">'+['open','in_progress','answered','closed'].map(s=>'<button onclick="supportStatus(\\''+x.id+'\\',\\''+s+'\\')">'+status(s)+'</button>').join('')+'</div><button class="ghost" style="width:100%;margin-top:10px" onclick="closeModal()">Закрыть</button></div></div>';return;}if(p==='audit'){modal.innerHTML='<div class="modal"><div class="sheet"><h3>'+esc(x.action)+'</h3><p class="sub">'+esc(x.created_at)+'<br>'+esc(x.resource_type)+'<br>'+esc(JSON.stringify(x.metadata||{}))+'</p><button class="primary" onclick="closeModal()">Закрыть</button></div></div>';return;}if(p==='products'&&!data.categories){data.categories=await bridge('api',{action:'categories.list'});data.games=await bridge('api',{action:'games.list'});data.productCategories=await bridge('api',{action:'product_categories.list'});}if(p==='games'&&!data.categories)data.categories=await bridge('api',{action:'categories.list'});editItem(p,x);}
async function changeOrder(id,s){try{await bridge('api',{action:'orders.status',payload:{id,status:s}});closeModal();toast('Статус заказа изменён');openPage('orders');}catch(e){toast(e.message);}}
async function supportStatus(id,s){try{await bridge('api',{action:'support.status',payload:{id,status:s}});closeModal();toast('Обращение обновлено');openPage('support');}catch(e){toast(e.message);}}
async function logout(){try{await bridge('logout');}catch(e){}loginView();toast('Сессия завершена');}
async function loadDashboard(){try{data.dashboard=await bridge('api',{action:'dashboard.summary'});homeView();}catch(e){loginView();toast(e.message);}}
window.openPage=openPage;window.homeView=homeView;window.markupView=markupView;window.saveGameMarkup=saveGameMarkup;window.helpView=helpView;window.editItem=editItem;window.selectItem=selectItem;window.closeModal=closeModal;window.showFields=showFields;window.editField=editField;window.changeOrder=changeOrder;window.supportStatus=supportStatus;window.logout=logout;
loginView();bridge('boot').then(r=>{if(r&&r.authenticated)loadDashboard();}).catch(e=>toast(e.message));
</script></body></html>`;

const web = new WebView();
web.shouldAllowRequest = async request => {
  const u=request.url||"";
  if(!u.startsWith("bleffadmin://bridge?d="))return !u.startsWith("javascript:");
  let msg;
  try{msg=JSON.parse(decodeURIComponent(u.split("?d=")[1]||""));}catch(e){return false;}
  let ok=true,result=null;
  try{
    if(msg.action==="boot"){
      const authenticated=await refreshSession();
      result={authenticated};
    }else if(msg.action==="login"){
      const code=String(msg.payload&&msg.payload.code||"");
      if(!/^\d{6}$/.test(code))throw new Error("Введите 6-значный код.");
      saveTokens(await post(AUTH_URL,{action:"login",code}));
      result={authenticated:true};
    }else if(msg.action==="api"){
      result=await adminApi(msg.payload.action,msg.payload.payload||{});
    }else if(msg.action==="upload_product_image"){
      const picked=await Photos.fromLibrary();
      if(!picked)throw new Error("Изображение не выбрано.");
      const bytes=Data.fromJPEG(picked,0.84);
      const signed=await adminApi("images.sign_upload",{file_name:"product.jpg",content_type:"image/jpeg"});
      if(!signed||!signed.signedUrl||!signed.publicUrl)throw new Error("Не удалось подготовить загрузку.");
      const upload=new Request(signed.signedUrl);
      upload.method="PUT";
      upload.timeoutInterval=90;
      upload.headers={"Content-Type":"image/jpeg","x-upsert":"false"};
      upload.body=bytes;
      await upload.load();
      const status=upload.response?upload.response.statusCode:0;
      if(status<200||status>=300)throw new Error("Storage upload failed (HTTP "+status+").");
      result=signed.publicUrl;
    }else if(msg.action==="logout"){
      const access=Keychain.contains(ACCESS_KEY)?Keychain.get(ACCESS_KEY):"";
      if(access){try{await post(AUTH_URL,{action:"logout"},access);}catch(e){}}
      clearTokens();result={loggedOut:true};
    }else throw new Error("Неизвестная команда.");
  }catch(e){ok=false;result=String(e.message||e);}
  const encoded=JSON.stringify(result);
  try{await web.evaluateJavaScript("window.__bridgeResult("+JSON.stringify(msg.id)+","+JSON.stringify(ok)+","+encoded+");");}catch(e){}
  return false;
};
await web.loadHTML(html);
await web.present(true);
Script.complete();
