// BLEFF STORE — Owner enrollment (Scriptable)
// Run once. The bootstrap secret is never saved on this device.
// After successful enrollment, remove ADMIN_BOOTSTRAP_SECRET from Supabase.

const API = "https://inejzjeefefmjgayjpeq.supabase.co/functions/v1/admin-enroll";

async function askSecure(title, message, placeholder) {
  const alert = new Alert();
  alert.title = title;
  alert.message = message;
  alert.addSecureTextField(placeholder, "");
  alert.addCancelAction("Отмена");
  alert.addAction("Продолжить");
  const choice = await alert.presentAlert();
  if (choice !== 0) return null;
  return alert.textFieldValue(0).trim();
}

async function askCode() {
  const alert = new Alert();
  alert.title = "Подтверждение TOTP";
  alert.message = "Открой приложение-аутентификатор и введи текущий 6-значный код BLEFF STORE.";
  alert.addTextField("000000", "");
  alert.addCancelAction("Отмена");
  alert.addAction("Подтвердить");
  const choice = await alert.presentAlert();
  if (choice !== 0) return null;
  return alert.textFieldValue(0).trim();
}

async function post(payload) {
  const request = new Request(API);
  request.method = "POST";
  request.timeoutInterval = 30;
  request.headers = { "Content-Type": "application/json" };
  request.body = JSON.stringify(payload);
  const data = await request.loadJSON();
  const status = request.response ? request.response.statusCode : 0;
  if (status < 200 || status >= 300) {
    throw new Error(data && data.error ? data.error : "HTTP " + status);
  }
  return data;
}

async function showMessage(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = message;
  alert.addAction("ОК");
  await alert.presentAlert();
}

try {
  const bootstrap = await askSecure(
    "BLEFF STORE",
    "Первичная регистрация владельца. Введи ADMIN_BOOTSTRAP_SECRET из Supabase. Код используется один раз и не сохраняется в Scriptable.",
    "64-символьный bootstrap-код"
  );
  if (!bootstrap) {
    Script.complete();
  } else {
    if (bootstrap.length < 40) throw new Error("Bootstrap-код слишком короткий.");
    const started = await post({ action: "begin", bootstrapSecret: bootstrap });
    if (started.status !== "totp_setup_required" || !started.secret) {
      throw new Error("Сервер вернул неожиданный ответ.");
    }

    const seedAlert = new Alert();
    seedAlert.title = "Сохрани TOTP-ключ";
    seedAlert.message = "Добавь этот ключ вручную в приложение-аутентификатор.\n\n" +
      started.secret + "\n\nКлюч показывается только один раз. Не отправляй его никому и не сохраняй в заметках.";
    seedAlert.addAction("Я сохранил ключ");
    seedAlert.addCancelAction("Отмена");
    const seedChoice = await seedAlert.presentAlert();

    if (seedChoice !== 0) {
      await showMessage("Регистрация начата", "Bootstrap уже использован. Ключ был показан только один раз. Если ты не сохранил его, не продолжай — потребуется безопасный сброс незавершённой регистрации.");
    } else {
      const code = await askCode();
      if (!code) {
        await showMessage("Регистрация не завершена", "Попробуй подтвердить TOTP до истечения 20 минут. Bootstrap повторно использовать нельзя.");
      } else {
        const result = await post({ action: "confirm", code });
        if (result.enrolled !== true) throw new Error("Сервер не подтвердил регистрацию.");
        await showMessage("Владелец зарегистрирован", "TOTP подтверждён. Теперь удали ADMIN_BOOTSTRAP_SECRET из Supabase → Edge Functions → Secrets. Это только первоначальная регистрация; вход и панель управления будут добавлены следующим этапом.");
      }
    }
  }
} catch (error) {
  await showMessage("Ошибка регистрации", String(error.message || error));
}
Script.complete();
