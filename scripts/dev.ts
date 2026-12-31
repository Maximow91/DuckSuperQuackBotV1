// Локальный запуск dev-бота одной командой: deno task dev:start.
// Скрипт сам ничего не запускает напрямую: он вызывает задачи из deno.json по имени
// (dev, dev:pgadmin, dev:tunnel, dev:serve, dev:webhook) и связывает их результаты.
// Команды, флаги и адреса правятся только в deno.json. Порядок шагов — в конце файла.

// Файл с переменными окружения, который читают локальные Edge Functions.
const envPath = "supabase/functions/.env";
// Адрес туннеля в выводе cloudflared; api.trycloudflare.com — служебный адрес, его пропускаем.
const tunnelUrlPattern = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/;
// Сколько ждать туннель и ответы функций, прежде чем сдаться: DNS-запись туннеля появляется ~30 с.
const waitTimeoutMs = 90_000;
// Публичный DNS (Cloudflare), через который проверяем, что адрес туннеля уже виден в интернете.
const publicDns = { ipAddr: "1.1.1.1", port: 53 };
// Ответ Telegram, когда он ещё не может найти адрес туннеля в DNS: в этом случае повторяем.
const unresolvedHostPattern = /resolve/i;
// Пауза между повторными попытками.
const retryDelayMs = 2_000;

// Запущенные фоновые задачи (dev:tunnel и dev:serve): их гасим при выходе.
// deno task передаёт сигнал остановки своей команде, поэтому cloudflared и serve тоже завершаются.
const children: Deno.ChildProcess[] = [];
// Флаг, чтобы остановка не выполнилась дважды (Ctrl+C и завершение serve).
let stopping = false;

// Печатает заголовок очередного шага.
function step(message: string) {
  console.log(`\n▶ ${message}`);
}

// Пауза на заданное число миллисекунд.
function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Готовит запуск задачи из deno.json: deno task <имя>. Вывод по умолчанию идёт в этот терминал.
function task(name: string, options: Deno.CommandOptions = {}) {
  return new Deno.Command("deno", { args: ["task", name], ...options });
}

// Проверяет, что supabase/functions/.env существует, иначе подсказывает, как его создать.
async function ensureEnvFile() {
  try {
    await Deno.stat(envPath);
  } catch (_error) {
    throw new Error(
      `${envPath} not found. Copy supabase/functions/.env.example to ${envPath} and fill it in.`,
    );
  }
}

// Шаг 1: задача dev — поднимает локальный стек; если он уже запущен, просто завершается.
async function startStack() {
  step("Starting the local Supabase stack (deno task dev)");
  const status = await task("dev").spawn().status;
  if (!status.success) {
    throw new Error("deno task dev failed");
  }
}

// Шаг 1а: задача dev:pgadmin — поднимает pgAdmin в сети стека (сеть появляется после шага 1).
// pgAdmin нужен только для просмотра базы, поэтому его сбой не останавливает запуск бота.
async function startPgAdmin() {
  step("Starting pgAdmin (deno task dev:pgadmin)");
  const status = await task("dev:pgadmin").spawn().status;
  if (!status.success) {
    console.error("  ✗ pgAdmin did not start, continuing without it");
  }
}

// Дочитывает вывод туннеля до конца и показывает только строки с ошибками (ERR).
async function printTunnelErrors(reader: ReadableStreamDefaultReader<string>) {
  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      return;
    }
    for (const line of value.split("\n")) {
      if (line.includes(" ERR ")) {
        console.error(`[tunnel] ${line}`);
      }
    }
  }
}

// Шаг 2: задача dev:tunnel — запускает туннель в фоне; адрес достаём из его вывода (stderr).
async function startTunnel(): Promise<string> {
  step("Opening a Cloudflare quick tunnel (deno task dev:tunnel)");
  const tunnel = task("dev:tunnel", { stdout: "null", stderr: "piped" })
    .spawn();
  children.push(tunnel);

  const reader = tunnel.stderr.pipeThrough(new TextDecoderStream()).getReader();
  // Если адрес не появился за waitTimeoutMs, останавливаем туннель: чтение ниже завершится.
  const timer = setTimeout(() => tunnel.kill(), waitTimeoutMs);
  let output = "";
  // Читаем вывод по кускам, пока в нём не найдётся адрес туннеля.
  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      clearTimeout(timer);
      throw new Error("dev:tunnel stopped before printing the tunnel URL");
    }
    output += value;
    const match = output.match(tunnelUrlPattern);
    if (match) {
      clearTimeout(timer);
      // Дальше читаем вывод в фоне, иначе cloudflared может зависнуть на переполненном канале.
      printTunnelErrors(reader);
      console.log(`  ${match[0]}`);
      return match[0];
    }
  }
}

// Строка PUBLIC_URL=... в supabase/functions/.env.
const publicUrlPattern = /^PUBLIC_URL=(.*)$/m;

// Шаг 3: сравнивает адрес туннеля с прежним PUBLIC_URL и, если он изменился, записывает новый
// (заменяет строку или добавляет её в конец). Возвращает true, если адрес изменился.
async function updatePublicUrl(publicUrl: string): Promise<boolean> {
  const text = await Deno.readTextFile(envPath);
  const previousUrl = text.match(publicUrlPattern)?.[1].trim() ?? "";
  if (previousUrl === publicUrl) {
    step(`PUBLIC_URL in ${envPath} is already the tunnel address`);
    return false;
  }
  step(`Writing PUBLIC_URL to ${envPath}`);
  const line = `PUBLIC_URL=${publicUrl}`;
  const next = publicUrlPattern.test(text)
    ? text.replace(publicUrlPattern, line)
    : `${text.trimEnd()}\n${line}\n`;
  await Deno.writeTextFile(envPath, next);
  return true;
}

// Шаг 4: задача dev:serve — раздаёт функции с перечитанным .env, их логи идут в этот терминал.
function serveFunctions(): Deno.ChildProcess {
  step("Serving Edge Functions, logs below (deno task dev:serve)");
  const serve = task("dev:serve").spawn();
  children.push(serve);
  return serve;
}

// Повторяет attempt каждые retryDelayMs, пока он не вернёт значение (не null) или не выйдет время.
async function waitFor<T>(
  label: string,
  attempt: () => Promise<T | null>,
): Promise<T> {
  const deadline = Date.now() + waitTimeoutMs;
  while (Date.now() < deadline) {
    const result = await attempt().catch(() => null);
    if (result !== null) {
      return result;
    }
    await sleep(retryDelayMs);
  }
  throw new Error(`${label}: no answer in ${waitTimeoutMs / 1000} s`);
}

// Шаг 5: ждёт, пока адрес туннеля появится в публичном DNS: запись публикуется не сразу (~30 с).
// Системный DNS Mac не трогаем: он запомнил бы «такого адреса нет» и долго не видел туннель.
// До туннеля должен достучаться Telegram, а не этот компьютер, поэтому проверяем через 1.1.1.1.
async function waitForTunnelDns(publicUrl: string) {
  step("Waiting for the tunnel address to appear in public DNS");
  const hostname = new URL(publicUrl).hostname;
  await waitFor("tunnel DNS", async () => {
    const addresses = await Deno.resolveDns(hostname, "A", {
      nameServer: publicDns,
    });
    return addresses.length > 0 ? true : null;
  });
}

// Ответ функции set-webhook: адрес вебхука и ответ Telegram (или список недостающих переменных).
type SetWebhookResult = {
  webhookUrl?: string;
  ok?: boolean;
  description?: string;
  missing?: string[];
};

// Шаг 6: задача dev:webhook — вызывает set-webhook (curl) и разбирает её JSON-ответ из stdout.
// Повторяет, пока в ответе нет нового адреса туннеля (сразу после запуска serve может ответить
// старый экземпляр функций со старым PUBLIC_URL) или пока Telegram не может найти адрес в DNS.
async function setWebhook(publicUrl: string) {
  step("Registering the Telegram webhook (deno task dev:webhook)");
  const expectedUrl = `${publicUrl}/functions/v1/telegram-webhook`;
  // Последний ответ: покажем его, если так и не дождались нужного адреса.
  let last: SetWebhookResult | null = null;
  try {
    last = await waitFor("dev:webhook", async () => {
      const { stdout } = await task("dev:webhook", {
        stdout: "piped",
        stderr: "null",
      }).output();
      const body: SetWebhookResult = JSON.parse(
        new TextDecoder().decode(stdout),
      );
      last = body;
      const isNewUrl = body.webhookUrl === expectedUrl;
      const isUnresolved = body.ok === false &&
        unresolvedHostPattern.test(body.description ?? "");
      return isNewUrl && !isUnresolved ? body : null;
    });
  } catch (error) {
    throw new Error(
      `${(error as Error).message}, last answer: ${JSON.stringify(last)}`,
    );
  }
  // Функция ответила с новым адресом: печатаем, принял ли его Telegram.
  if (last.ok) {
    console.log(`  ✓ ${expectedUrl}`);
  } else {
    console.error(`  ✗ Telegram refused: ${last.description}`);
  }
}

// Останавливает dev:tunnel и dev:serve и завершает скрипт; стек Supabase и pgAdmin продолжают работать.
async function shutdown(code: number) {
  if (stopping) {
    return;
  }
  stopping = true;
  console.log(
    "\n▶ Stopping dev:tunnel and dev:serve (the stack and pgAdmin keep running)",
  );
  for (const child of children) {
    try {
      child.kill("SIGTERM");
    } catch (_error) {
      continue;
    }
  }
  await Promise.allSettled(children.map((child) => child.status));
  Deno.exit(code);
}

// Ctrl+C в терминале: аккуратно останавливаем фоновые задачи.
Deno.addSignalListener("SIGINT", () => shutdown(0));

// Основной сценарий: шаги по порядку; при любой ошибке печатаем её и останавливаем задачи.
try {
  await ensureEnvFile();
  await startStack();
  await startPgAdmin();
  const publicUrl = await startTunnel();
  const isNewUrl = await updatePublicUrl(publicUrl);
  const serve = serveFunctions();
  // Вебхук регистрируем, только если адрес туннеля изменился: иначе он уже стоит на нём.
  if (isNewUrl) {
    await waitForTunnelDns(publicUrl);
    await setWebhook(publicUrl);
  } else {
    step("Tunnel address unchanged, the webhook is already registered");
  }
  console.log("\n✓ Dev bot is live. Press Ctrl+C to stop.\n");
  // Скрипт работает, пока работает dev:serve; если он завершится сам, гасим и туннель.
  const status = await serve.status;
  await shutdown(status.code);
} catch (error) {
  console.error(`\n✗ ${(error as Error).message}`);
  await shutdown(1);
}
