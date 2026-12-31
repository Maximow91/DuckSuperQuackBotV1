# DuckSuperQuackBot: архитектура бота

Эти правила относятся ко всему проекту. Здесь Telegram-бот на Supabase Edge Functions (Deno, TypeScript): апдейты приходят через вебхук в функцию `telegram-webhook`. Код разделён на три слоя, правила ниже. Каждое изменение и каждая новая функция следуют этим правилам.

## Архитектура: урезанная чистая архитектура из трёх слоёв

```
DuckSuperQuackBotV1/
├── AGENTS.md
├── README.md                              описание бота, команды, ручная проверка, запуск и деплой
├── deno.json                              задачи локальной разработки: deno task dev:start и остальные
├── .gitignore                             .env и .env.* (кроме .env.example), supabase/.temp и supabase/.branches
├── .vscode/settings.json                  расширение Deno в VS Code
├── .claude/                               настройки Claude Code (settings.json) и скилл skills/design-new-feature
├── docs/                                  specs/ (ТЗ), use-cases/user/ и c4/ (.puml), screenshots/dialog.png
├── scripts/
│   └── dev.ts                             dev:start: вызывает задачи из deno.json по порядку
└── supabase/
    ├── config.jsonc                       конфигурация Supabase CLI: функции (verify_jwt: false), порты локального стека
    ├── pgadmin/servers.json               сервер локальной базы для pgAdmin (задача dev:pgadmin)
    ├── functions/                         точки входа: по папке на Edge Function
    │   ├── .env.example                   шаблон переменных окружения; .env — в .gitignore
    │   ├── telegram-webhook/              index.ts (вебхук бота), deno.json, deno.lock, .npmrc
    │   ├── set-webhook/                   index.ts (регистрирует вебхук), deno.json, deno.lock, .npmrc
    │   └── health/                        index.ts (проверка, что функции отвечают), deno.json, deno.lock, .npmrc
    └── src/                               общий код бота, его импортируют функции
        ├── config.ts                          config: настройки из переменных окружения, findMissing()
        ├── presentation/
        │   ├── telegram-webhook-router.ts         telegramWebhookRouter: route(update) → разбор и выбор use case
        │   ├── start-presenter.ts                 startPresenter: greeting(firstName) → текст
        │   ├── get-weather-presenter.ts           getWeatherPresenter: currentWeather, cityMissing, cityTooLong, cityNotFound, unavailable → текст
        │   ├── convert-currency-presenter.ts      convertCurrencyPresenter: converted, invalidRequest, tooLarge, unknownCurrency, unavailable → текст
        │   ├── get-duck-photo-presenter.ts        getDuckPhotoPresenter: caption, unavailable → текст
        │   ├── get-joke-presenter.ts              getJokePresenter: joke, invalidRequest, notFound, unavailable → текст
        │   ├── get-dog-photo-presenter.ts         getDogPhotoPresenter: unavailable, photoNotSent → текст
        │   ├── translate-text-presenter.ts        translateTextPresenter: translated, textMissing, textTooLong, notRussian, unavailable → текст
        │   └── unknown-command-presenter.ts       unknownCommandPresenter: commandList() → текст
        ├── application/
        │   ├── start-use-case.ts                  startUseCase: execute({ chatId, replyToMessageId, firstName })
        │   ├── get-weather-use-case.ts            getWeatherUseCase: execute({ chatId, replyToMessageId, city })
        │   ├── convert-currency-use-case.ts       convertCurrencyUseCase: execute({ chatId, replyToMessageId, amount, fromCurrency, toCurrency })
        │   ├── get-duck-photo-use-case.ts         getDuckPhotoUseCase: execute({ chatId, replyToMessageId })
        │   ├── get-joke-use-case.ts               getJokeUseCase: execute({ chatId, replyToMessageId, category })
        │   ├── get-dog-photo-use-case.ts          getDogPhotoUseCase: execute({ chatId, replyToMessageId })
        │   ├── translate-text-use-case.ts         translateTextUseCase: execute({ chatId, replyToMessageId, text })
        │   └── unknown-command-use-case.ts        unknownCommandUseCase: execute({ chatId, replyToMessageId })
        └── adapters/
            ├── weather-api-client.ts              weatherApiClient: getCurrentWeather(city, language)
            ├── frankfurter-api-client.ts          frankfurterApiClient: getRate(base, quote)
            ├── duck-api-client.ts                 duckApiClient: getRandomPhotoUrl()
            ├── joke-api-client.ts                 jokeApiClient: getJoke(category, safeMode)
            ├── dog-api-client.ts                  dogApiClient: getRandomPhotoUrl()
            ├── workers-ai-client.ts               workersAiClient: translate(text)
            └── telegram-api-client.ts             telegramApiClient: getUpdates, sendMessage, sendPhoto, setWebhook
```

Presentation — это primary (driving) адаптеры: то, что «пинает» приложение; сейчас его пинает Edge Function. При смене платформы меняются только точки входа в `supabase/functions/` и presentation, `application/` и `adapters/` остаются прежними.

### Слои

| Слой | Папка | Отвечает за | Импортирует | Не знает про |
|---|---|---|---|---|
| Presentation | `supabase/src/presentation/` | маршрутизация сообщения Telegram и разбор аргументов в значения нужных типов, выбор use case; presenter'ы с текстами ответов. HTTP-запрос не разбирает | use case'ы из application, соседние файлы presentation, `config` | adapters, `fetch`, бизнес-правила |
| Application | `supabase/src/application/` | сценарии бота: бизнес-правила, выбор исхода, кому и в каком порядке отправить ответ | клиенты из adapters; **временно** свой `...Presenter` из presentation | HTTP, Edge Functions, формат Telegram, тексты ответов |
| Adapters | `supabase/src/adapters/` | разговор с внешними сервисами: адрес, ключ, формат запроса, статусы, тайм-ауты | `config` | use case'ы, presenter'ы, тексты для пользователя |

Точки входа `supabase/functions/*/index.ts` и `config.ts` — не слои. Функция — точка сборки: разбирает HTTP-запрос (метод, секрет, тело), вызывает presentation и возвращает HTTP-ответ. Весь разбор HTTP живёт в функциях. `config.ts` — общий объект настроек: его импортирует тот, кому нужно значение.

### Направление зависимостей

**Только сверху вниз: presentation → application → adapters.**

- Слой импортирует только слой ровно под собой. Presentation не обращается к adapters напрямую.
- Нижний слой ничего не знает о верхних и ничего из них не импортирует. **Единственное временное исключение: use case импортирует свой `...Presenter` из presentation** и вызывает его, чтобы получить текст ответа. Presenter — чистые функции: берёт смысл (`converted({...})`, `unavailable()`), возвращает строку, ничего не импортирует из application и adapters и не ходит в сеть. Входные типы presenter описывает сам, а не импортирует из adapters. Исключение уйдёт с введением инверсии зависимостей: presenter станет параметром `execute`. Других импортов снизу вверх не заводим.
- Импорты внутри одного слоя разрешены. Правило выше запрещает только прыжки через слой и импорты снизу вверх.
- Точка входа импортирует `config`, presentation и, только в `set-webhook`, `telegramApiClient` из adapters: регистрация вебхука — служебное действие, а не сценарий бота. Use case'ы точка входа не вызывает: это делает роутер. `health` не импортирует ничего из `supabase/src`: ответ целиком в её `index.ts`.
- Общий код лежит в `supabase/src/`: три папки слоёв и `config.ts`. Функции импортируют его относительным путём (`../../src/presentation/telegram-webhook-router.ts`); Supabase CLI при деплое включает эти файлы в бандл функции. В документации Supabase общий код описан в `supabase/functions/_shared`, наш вариант с `supabase/src` проверен по исходникам CLI и деплоем.
- **Без dependency inversion.** Никаких интерфейсов, портов, передачи зависимостей параметрами или фабрик. Верхний слой импортирует нижний объект по имени и вызывает его напрямую.

### Объекты, а не классы

- **Классы не используем.** Каждый модуль слоя экспортирует один объект-литерал как `export const`: роутер, presenter, use case, клиент. Рядом можно экспортировать тип (`export type TelegramUpdate`, `export type CurrentWeather`).
- Состояние и настройки (например, `baseUrl`) хранятся полями объекта.
- В адаптере методы обращаются к своему объекту через `this` (`this.baseUrl`), как в конспекте. Это работает, потому что их всегда вызывают через объект: `telegramApiClient.sendMessage(...)`.
- Если метод передаётся как колбэк без объекта (`array.map(obj.method)`), `this` в нём будет `undefined`. В таком методе обращаемся к объекту по имени (`telegramApiClient.baseUrl`).
- Модуль при импорте не ходит в сеть. Единственное действие при загрузке — `telegram-webhook` пишет в лог, каких переменных не хватает.

### Ответственность слоёв (separation of concerns)

**Adapters** — единственное место, которое знает, как разговаривать с внешними системами (Telegram Bot API, WeatherAPI.com, Frankfurter, random-d.uk, JokeAPI, Dog CEO, Cloudflare Workers AI); один клиент на один сервис:
- адрес API и токен, имена методов, `secret_token`, тело запроса и заголовки;
- методы принимают простые значения и сами собирают формат Telegram (`sendMessage(chatId, text, replyToMessageId)` → `{ chat_id, text, reply_parameters: { message_id } }`; без `replyToMessageId` поля `reply_parameters` в запросе нет);
- `sendPhoto(chatId, photoUrl, caption, replyToMessageId)`: подпись необязательна, при `caption === null` поля `caption` в запросе нет (у `/duck` подпись есть, у `/dog` нет);
- `getUpdates(offset)` — для polling, сейчас не используется: при включённом вебхуке Telegram его не обслуживает;
- `setWebhook(webhookUrl)` получает URL параметром, передаёт `secret_token` из `config.webhookSecret` и возвращает ответ Telegram целиком (`{ ok, result, description }`). При сетевой ошибке или тайм-ауте бросает исключение.

**Application** — логика бота (сценарий):
- решает, **что произошло** (запрос некорректен, сумма слишком большая, валюта неизвестна, сервис недоступен, успех), вызывает соответствующий метод своего presenter и отправляет полученный текст через `telegramApiClient`; сценарий (кому, сколько сообщений, в каком порядке) остаётся в use case;
- **не знает текстов ответов**, эмодзи, формата чисел и подсказок команд: всё это в presenter;
- получает уже разобранные данные нужных типов (`{ chatId }`, `{ chatId, city }`, `{ chatId, amount, fromCurrency, toCurrency }`, где `amount` — число), а не сырой апдейт Telegram и не строку команды; отсутствующее или неразобранное значение приходит как `null`;
- проверяет бизнес-правила (сумма больше нуля и не больше `maxAmount`, длина города в символах Unicode, валюта известна сервису, категория шутки — одно слово из латинских букв, текст для перевода не длиннее 500 символов Unicode и с русской буквой) и на `null` сам выбирает ответ: вызывающей стороне не доверяет и проверяет правила, даже если presentation их уже отсёк;
- один сценарий — один use case; новую команду добавляем в два места: пример в приветствие `startPresenter` и строку в список команд `unknownCommandPresenter` (`/start` в этот список не входит);
- не знает про HTTP, Edge Functions, `fetch`, формат Telegram и расписание.

**Presentation** — как к нам стучатся снаружи:
- `telegramWebhookRouter.route(update)` получает уже прочитанный JSON апдейта (метод и секрет проверила точка входа), делит текст на команду (до первого пробела, без `@имя_бота`, в нижнем регистре) и аргумент (всё остальное: `argument` с одиночными пробелами и `rawArgument` без пробелов по краям, с переносами строк и пробелами внутри) и через `switch` выбирает use case;
- роутер разбирает аргумент в значения нужных типов: это формат вызывающей стороны, а не бизнес-правило. Разбор живёт в локальных (не экспортируемых) функциях `parse...` в конце файла роутера, а `route` только вызывает их и use case. Не смог разобрать или значения нет — передаёт `null`, а не отвечает пользователю сам: use case вызывается всегда, тексты ответов только в presenter'ах, которые вызывает use case;
- аргумент `/convert` делится на сумму (первое слово), исходную валюту (второе) и целевую валюту (остальное). Сумма — число (`12,5` → `12.5`, `-5` → `-5`: знак разбирается, а запрет отрицательных — бизнес-правило), коды валют — три латинские буквы в верхнем регистре. Лишние слова попадают в целевую валюту и дают `null`;
- для `/weather` пустой аргумент — `null`;
- для `/translate` роутер передаёт `rawArgument` как `text`: переносы строк и пробелы внутри сохраняются (ТЗ `06-translate.md`, FR-2.5), пустой — `null`. Длину и русскую букву проверяет `translateTextUseCase`;
- для `/joke` роутер передаёт весь текст после команды как `category` (`argument`, пробелы схлопнуты до одного); пустой — `null` (шутка из любой категории). Категорию роутер не проверяет: правило «одно слово из латинских букв» — бизнесовое, его проверяет `getJokeUseCase`, как длину города проверяет `getWeatherUseCase`;
- для `/start` роутер передаёт имя отправителя (`from.first_name`); если сообщение отправлено от имени группы или канала (есть `sender_chat`) или имени нет, передаёт `null`;
- неизвестная команда и обычный текст идут в `unknownCommandUseCase`;
- роутер вызывает только use case, presenter'ы не вызывает;
- **presenter** (`...Presenter`) — единственное место с текстами ответов бота, эмодзи, форматом чисел и подсказками формата команд (русский текст из ТЗ); один presenter на один use case, объект с методами по исходам. Методы обращаются к своему объекту по имени (`convertCurrencyPresenter.formatHint`).

### Именование

| Роль | Объект (camelCase) | Файл (kebab-case) |
|---|---|---|
| Edge Function | — | `supabase/functions/telegram-webhook/index.ts` |
| Presentation, роутер | `telegramWebhookRouter` | `telegram-webhook-router.ts` |
| Presentation, presenter | `convertCurrencyPresenter` | `convert-currency-presenter.ts` |
| Application | `convertCurrencyUseCase` | `convert-currency-use-case.ts` |
| Adapters | `telegramApiClient` | `telegram-api-client.ts` |

Суффиксы ролей: `...Router` для роутеров в presentation, `...Presenter` для текстов ответов в presentation, `...UseCase` в application, `...Client` в adapters. Главный метод use case — `execute`, роутера — `route`. Один объект — один файл. Имена папок слоёв: `presentation`, `application`, `adapters`. Имя функции — kebab-case, оно же часть адреса: `/functions/v1/<имя>`.

Имя use case одинаково на use case диаграмме, на C4 и в коде: `UC_ConvertCurrency` ↔ `uc-convert-currency.puml` ↔ `convertCurrencyUseCase` ↔ `convert-currency-use-case.ts`. Presenter называется так же, как его use case: `convertCurrencyUseCase` ↔ `convertCurrencyPresenter`. Если use case уже есть в коде, под код переименовывается диаграмма; для нового сценария имя задаёт use case диаграмма.

### Куда класть новое

- Новый сценарий поведения бота → новый `...UseCase` в `application/` с методом `execute` и парный `...Presenter` в `presentation/` с текстами ответов; команда — новая ветка `switch` в `telegramWebhookRouter`.
- Новый внешний сервис (другой API, файл, база) → новый `...Client` в `adapters/`.
- Новый HTTP-адрес → новая Edge Function: `supabase functions new <имя>`, запись в `supabase/config.jsonc` с `verify_jwt: false` (если вызывающая сторона не присылает JWT), свой `deno.json` с точными версиями. Разбор HTTP-запроса — в её `index.ts`; если функция вызывает сценарий бота, маршрутизация — в `...Router` в presentation. Имя функции добавить в команду деплоя в `README.md` и на deployment-диаграммы.
- Новая низкоуровневая деталь общения с Telegram (endpoint, content type, JSON, форматирование) → метод `telegramApiClient`. Use case передаёт смысл, а адаптер собирает формат Telegram.

## Edge Functions

| Функция | Метод | Что делает | Ответы |
|---|---|---|---|
| `telegram-webhook` | `POST` | вебхук бота: проверяет секрет, передаёт апдейт в `telegramWebhookRouter.route` | `200 {}`; `401 { message: "Unauthorized" }` без верного секрета; `405` с `Allow: POST` на другие методы |
| `set-webhook` | `POST` | регистрирует вебхук: `config.publicUrl` + `/functions/v1/telegram-webhook`, вызывает `telegramApiClient.setWebhook` | `200 { webhookUrl, ok, result, description }` (ответ Telegram как есть, `ok: false` тоже `200`); `500 { message, missing }`, если не хватает переменных; `502`, если Telegram недоступен; `405` с `Allow: POST` |
| `health` | `GET` | показывает, что функции запущены: ответ целиком в `index.ts`, без секрета, слоёв, use case'а и внешних сервисов | `200 { status: "ok" }`; `405` с `Allow: GET` |

- Каждая функция экспортирует `export default { fetch: withSupabase({ auth: "none" }, handler) }` из `npm:@supabase/server`. Авторизацию мы не используем: Telegram не присылает JWT. Поэтому авторизация выключена на двух уровнях: шлюз Supabase (`verify_jwt: false` в `supabase/config.jsonc`) и код (`auth: "none"`). `withSupabase` требует переменные `SUPABASE_URL` и `SUPABASE_PUBLISHABLE_KEY`: их задают облако и локальный стек, в `.env` их не пишем.
- Supabase принимает методы `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`; `HEAD` до функции не доходит. Платформа сама health checks не делает: `health` вызывает человек или внешний мониторинг.
- `set-webhook` открыта без авторизации: вызвать её может кто угодно, но она ставит вебхук только на наш же `PUBLIC_URL` с нашим секретом.
- Лимиты Edge Functions (Free): wall clock 150 с, CPU 2 с на запрос. Сценарий бота укладывается: самый долгий запрос — Workers AI с тайм-аутом 20 секунд.

## Работа с Telegram Bot API

- Каждый метод адаптера сам делает свой `fetch`: `getUpdates` — `GET` с `offset` в query, `sendMessage`, `sendPhoto` и `setWebhook` — `POST` с JSON-телом (`Content-Type: application/json`).
- У каждого запроса к Telegram есть тайм-аут: `AbortSignal.timeout(this.timeoutMs)`, `timeoutMs: 10000`. Больше, чем у клиентов данных (кроме Workers AI): в `sendPhoto` Telegram сам скачивает картинку.
- Ответ Telegram на `data.ok` не проверяем и ошибку не бросаем, как в конспекте. Исключение — `sendPhoto`: картинку по ссылке скачивает Telegram и может отказать, поэтому при `!response.ok` метод бросает исключение. `setWebhook` возвращает ответ целиком: `set-webhook` отдаёт его в ответе и пишет в лог. Ответ `ok: false` на `sendMessage` сейчас не виден нигде; сетевая ошибка или тайм-аут `sendMessage` бросает исключение, его ловит точка входа `telegram-webhook` (см. «Вебхук»).
- Реплай — поле `reply_parameters: { message_id }` в `sendMessage` и `sendPhoto`. Устаревший `reply_to_message_id` не используем.
- `parse_mode` не используем: текст уходит как есть, поэтому `<`, `*`, `_` от пользователя не нужно экранировать.

## Работа с внешними API данных

- `weatherApiClient.getCurrentWeather(city, language)` — `GET https://api.weatherapi.com/v1/current.json` с параметрами `key`, `q`, `lang`. Возвращает `{ city, country, localTime, condition, temperature, feelsLike, windKph, humidity }`. «Город не найден» — `400` с `error.code` `1006` (`notFoundCode`), любой другой `400` — исключение.
- `frankfurterApiClient.getRate(base, quote)` — `GET https://api.frankfurter.dev/v2/rate/{base}/{quote}`, без ключа. Возвращает `{ rate, date }`. Суммы API не пересчитывает, умножает use case.
- `duckApiClient.getRandomPhotoUrl()` — `GET https://random-d.uk/api/v2/random?type=jpg`, без ключа. Возвращает адрес картинки (`url`), `null` не бывает.
- `dogApiClient.getRandomPhotoUrl()` — `GET https://dog.ceo/api/breeds/image/random`, без ключа. Возвращает адрес картинки (`message`), `null` не бывает. Успех — только успешный статус (`2xx`) со `status: "success"` и строкой-адресом `https://…` в `message`, всё остальное — исключение.
- `workersAiClient.translate(text)` — `POST https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/@cf/mistralai/mistral-small-3.1-24b-instruct`, заголовок `Authorization: Bearer <токен>`. Тело: `messages` (инструкция, два примера и текст между `<text>` и `</text>`), `temperature: 0`, `max_tokens` — `max(64, длина текста в символах)`. Возвращает перевод из `result.response` как есть, `null` не бывает. Успех — только успешный статус (`2xx`) с `success: true` и непустой строкой в `result.response`; всё остальное, включая исчерпанную квоту (`429`, код `3036`), — исключение. Текст исключения: при HTTP-ошибке — статус и код Cloudflare (`Workers AI: status 429, code 3036`), при неожиданном ответе — `Workers AI: unexpected response`, при сбое сети или тайм-ауте — исходная ошибка `fetch`. Тайм-аут — 20 секунд: языковой модели нужно больше времени, чем API данных (5 секунд).
- `jokeApiClient.getJoke(category, safeMode)` — `GET https://v2.jokeapi.dev/joke/{category}`, без ключа; при `safeMode` добавляет параметр `safe-mode`. Категорию передаёт через `encodeURIComponent`, `null` — как `Any`. Возвращает `{ category, type: "single", text }` или `{ category, type: "twopart", setup, delivery }`. Нет шуток (неизвестная категория или Dark в безопасном режиме) — `400` с `code` `106` (`notFoundCode`) → `null`.
- Статус проверяем сами: `fetch` не бросает исключение на 4xx и 5xx. Не найдено (у Frankfurter `404` и `422`, у WeatherAPI код `1006`, у JokeAPI `400` с кодом `106`) — адаптер возвращает `null`. Остальные плохие статусы — `throw new Error(...)`.
- У запроса есть таймаут: `AbortSignal.timeout(this.timeoutMs)`.
- Use case ловит исключение адаптера, пишет `error.message` в консоль (`(error as Error).message`) и отвечает пользователю, что сервис недоступен. В `try` только запрос к API, без `sendMessage`. В `getDuckPhotoUseCase` в `try` есть ещё `sendPhoto`: для пользователя оба сбоя означают одно и то же. В `getDogPhotoUseCase` два `try` и два ответа (ТЗ `05-dog.md`): сбой Dog CEO — `unavailable`, отказ Telegram в `sendPhoto` — `photoNotSent`.
- Бизнес-правила ввода проверяет use case до запроса к API (формат разбирает presentation). Адаптер текст для пользователя не формирует.
- Константа лежит полем объекта в том слое, который отвечает за её смысл: бизнес-правила `maxAmount`, `language`, `maxCityLength`, `categoryPattern`, `safeMode`, `maxTextLength`, `russianLetterPattern` — в use case; отображение `resultDigits` и `formatHint` (у `/convert`, `/weather`, `/joke` и `/translate` свой; у `/joke` в нём список категорий) — в presenter; `baseUrl`, `timeoutMs` и `notFoundCode` — в адаптере, там же модель, инструкция с примерами и `minMaxTokens` у `workersAiClient`. Общего файла констант нет.

## Вебхук

- Адрес вебхука — `config.publicUrl` + `/functions/v1/telegram-webhook`. Ставит его функция `set-webhook` по `POST`: в облаке после деплоя или смены `PUBLIC_URL` и `WEBHOOK_SECRET`, локально — `deno task dev:start` (задача `dev:webhook`), если адрес туннеля изменился.
- `PUBLIC_URL` — публичный адрес без `/` в конце: в облаке — `https://<id проекта>.supabase.co` (не адрес Dashboard), локально — адрес Cloudflare Quick Tunnel. Адрес туннеля меняется при каждом запуске, `dev:start` вписывает его сам.
- У Telegram один вебхук на бота, поэтому ботов два: продакшн-бот (токен в секретах Supabase) и отдельный dev-бот для локальной разработки (токен в `supabase/functions/.env`). Локальный запуск ставит вебхук dev-боту и не трогает продакшн-бота. Если запустить локально с продакшн-токеном, вебхук продакшн-бота перейдёт на туннель; вернуть его — `curl -X POST https://<id проекта>.supabase.co/functions/v1/set-webhook`.
- `telegram-webhook` проверяет заголовок `X-Telegram-Bot-Api-Secret-Token`. Не совпал с `config.webhookSecret` — `401 { message: "Unauthorized" }`.
- После проверки секрета функция всегда отвечает Telegram `200 {}` (ТЗ 01, NFR-1): чтение JSON и вызов `telegramWebhookRouter.route` обёрнуты в `try/catch`, ошибка пишется в лог как `webhook: <сообщение>`. Так Telegram не присылает апдейт повторно и пользователь не получает дубль ответа; если Telegram недоступен, ответ пользователю теряется, след остаётся в логах.
- Роутер берёт `update.message`, а если его нет, `update.edited_message`: правка сообщения работает как новая команда. На исправленное сообщение бот отвечает реплаем (FR-1.4): роутер передаёт в use case `replyToMessageId` — id исправленного сообщения, для нового сообщения `null`. Use case передаёт его в `sendMessage` и `sendPhoto`.
- Новое сообщение без текста (стикер, фото) в личном чате (`chat.type === "private"`) роутер передаёт в `unknownCommandUseCase`.
- Остальные апдейты без текста (группы, правки, служебные события) роутер пропускает, функция отвечает `200 {}`.

## Код

- TypeScript, Deno 2. Edge Runtime исполняет код совместимо с Deno 2.1 (видно в логе `supabase functions serve`): новые API Deno проверять на совместимость.
- Общий код в `supabase/src` импортирует только соседние файлы относительным путём с расширением `.ts` и внешних пакетов не использует.
- Зависимости — только в `deno.json` каждой функции (рекомендация Supabase), с точными версиями: `jsr:@supabase/functions-js@2.121.0` (типы Edge Runtime) и `npm:@supabase/server@1.10.0` (`withSupabase`). `deno.lock` лежит рядом, но деплой Supabase его не читает, поэтому версии закреплены в `deno.json`. Новые пакеты — только по договорённости.
- Корневой `deno.json` содержит только задачи. Импорты функций он не видит, поэтому `deno check` запускаем из папки функции (см. «Проверка»).
- Обработчик, который ничего не ждёт, не помечаем `async` (линтер `require-await`): возвращаем `Promise.resolve(...)`, как в `health`.
- Ошибку в `catch` читаем как `(error as Error).message`.
- Комментариев в коде не пишем. Что делает слой и чего он не знает, описано в этом файле. Исключения: короткий комментарий в одну строку над каждой локальной функцией `parse...` в роутере (что она возвращает и когда `null`), комментарии в `scripts/` (по просьбе владельца) и строка из шаблона Supabase над импортом `edge-runtime.d.ts`.

## Конфигурация и секреты

- Настройки из переменных окружения собирает один объект `config` в `supabase/src/config.ts` через `Deno.env.get(...) ?? ""`: `telegramToken` (`TELEGRAM_TOKEN`), `webhookSecret` (`WEBHOOK_SECRET`), `weatherApiKey` (`WEATHER_API_KEY`), `publicUrl` (`PUBLIC_URL`), `cloudflareAccountId` (`CLOUDFLARE_ACCOUNT_ID`), `cloudflareApiToken` (`CLOUDFLARE_API_TOKEN`). Слои импортируют его как `../config.ts` и читают поля (`config.telegramToken`); `Deno.env` напрямую больше никто не читает.
- `config.findMissing()` проходит по строковым полям объекта и возвращает имена пустых переменных (`telegramToken` → `TELEGRAM_TOKEN`), кроме полей из `optionalFields`; проверяется только наличие. Необязательны `cloudflareAccountId` и `cloudflareApiToken`: без них не работает только `/translate`.
- Отсутствие переменных: `set-webhook` отвечает `500 { message, missing }` и вебхук не ставит; `telegram-webhook` при загрузке пишет в лог, каких переменных нет, и продолжает работать.
- Локально переменные лежат в `supabase/functions/.env`: его читают `supabase start` и `supabase functions serve` при запуске, поэтому после правки нужен `deno task dev:serve` (или `dev:start`). Шаблон с пояснениями — `supabase/functions/.env.example`, в нём имена переменных без значений. В облаке — секреты Supabase: `supabase secrets set ИМЯ=значение` или `--env-file <файл>`; функции видят новые секреты сразу, без повторного деплоя.
- Новая переменная → поле в `config` (и в `optionalFields`, если она необязательна), строка в `supabase/functions/.env.example`, значение в `supabase/functions/.env` и `supabase secrets set` в облаке.
- `config.weatherApiKey` читает только `weatherApiClient`. Ключ уходит в адресе запроса, поэтому адрес в лог не выводим.
- `config.cloudflareAccountId` и `config.cloudflareApiToken` читает только `workersAiClient`. Идентификатор аккаунта уходит в адресе запроса, поэтому адрес в лог не выводим.
- `config.telegramToken` читает только `telegramApiClient`. `config.webhookSecret` — адаптер (отправить в `setWebhook`) и `telegram-webhook` (проверить заголовок). `config.publicUrl` — `set-webhook`.
- `.env` и `.env.*` (кроме `.env.example`) в `.gitignore`. **Никогда не коммитить** их и не вписывать токен или секрет в код. Репозиторий публичный.

## Локальная разработка

- Нужны Docker, Supabase CLI, Deno и cloudflared. Все команды локальной разработки — задачи в корневом `deno.json`; меняем их только там.
- `deno task dev:start` (`scripts/dev.ts`) вызывает задачи по имени: `dev` (стек) → `dev:pgadmin` (pgAdmin; сбой не останавливает запуск) → `dev:tunnel` (туннель, адрес берётся из его вывода) → запись `PUBLIC_URL` в `supabase/functions/.env` → `dev:serve` (функции с новым `.env`, логи в терминале) → ожидание DNS-записи туннеля через `1.1.1.1` → `dev:webhook` (повторяется, пока Telegram не примет новый адрес). Запись `PUBLIC_URL`, ожидание DNS и `dev:webhook` выполняются, только если адрес туннеля отличается от прежнего `PUBLIC_URL`; иначе вебхук уже стоит на нём. Ctrl+C останавливает туннель и `functions serve`, стек и pgAdmin продолжают работать.
- Своих команд, флагов и адресов в `scripts/dev.ts` не заводим: только логика связки задач (путь к `.env`, шаблон адреса туннеля, тайм-ауты).
- Локальный стек запускается без Auth, Storage, Realtime, imgproxy, Mailpit и Supavisor (`supabase start -x …` в задаче `dev`). Postgres CLI выключить не даёт, он же хранит логи; Studio (`127.0.0.1:54323`) и сбор логов (logflare, vector) оставлены.
- pgAdmin (`127.0.0.1:5050`) — отдельный контейнер `duck_pgadmin` (`dpage/pgadmin4` с точной версией) в сети стека `supabase_network_DuckSuperQuackBotV1`, рядом со Studio, а не вместо неё. Задача `dev:pgadmin` пересоздаёт контейнер; desktop-режим без входа и без мастер-пароля, порт открыт только на `127.0.0.1`. Сервер «Duck local» (`supabase_db_DuckSuperQuackBotV1:5432`) импортируется из `supabase/pgadmin/servers.json` один раз, при создании volume `duck_pgadmin_data`; пароль базы (`postgres`) вводится в pgAdmin при первом подключении и хранится в том же volume. `PGADMIN_DEFAULT_EMAIL` и `PGADMIN_DEFAULT_PASSWORD` в задаче фиктивные: образ требует их при первом запуске, в desktop-режиме вход не нужен. `dev:down` и `dev:reset` сначала удаляют контейнер pgAdmin (он подключён к сети стека), `dev:reset` удаляет и его volume. Имена сети и контейнера базы строятся из `project_id` в `supabase/config.jsonc`: при его смене поправить `dev:pgadmin` и `servers.json`.
- Новая DNS-запись туннеля появляется примерно через 30 секунд. Системный DNS macOS запоминает отрицательный ответ, поэтому до появления записи адрес туннеля с самого Mac не запрашиваем: `dev:start` ждёт её через публичный DNS. Telegram это не касается.
- Версии сервисов локального стека `supabase link` берёт из облачного проекта (`supabase/.temp/*-version`). Если такого образа нет (`manifest unknown`), удалить соответствующий файл из `supabase/.temp`: CLI возьмёт свою версию.
- Отладка: `deno task dev:serve:inspect`, затем `chrome://inspect` → Configure → `127.0.0.1:8083`.

## Деплой

- Бот работает в Supabase Cloud, проект связан через `supabase link`. Деплой ручной: `supabase functions deploy health telegram-webhook set-webhook`. Push в GitHub ничего не деплоит; Supabase CLI собирает каждую функцию вместе с импортируемыми файлами из `supabase/src` и загружает через Supabase Management API.
- После деплоя или смены `PUBLIC_URL` и `WEBHOOK_SECRET` — `curl -X POST https://<id проекта>.supabase.co/functions/v1/set-webhook`; проверка — `GET https://<id проекта>.supabase.co/functions/v1/health`.
- Деплой, `supabase secrets set` и регистрацию вебхука продакшн-бота выполняет владелец проекта сам; агент пишет команды.

## Диаграммы

- C4-диаграммы лежат в `docs/c4/` в формате PlantUML: context, container, component, deployment. Картинки диаграмм (PNG, SVG) в репозитории не храним: в `docs/c4/` и `docs/use-cases/` лежат только `.puml`. Единственная картинка в `docs/` — скриншот диалога `docs/screenshots/dialog.png` для README: он не рендерится из `.puml`.
- Context, container и component показывают продакшн-схему: Telegram доставляет вебхук в функцию `telegram-webhook` в Supabase Cloud напрямую. Deployment разделена на две: `4-deployment-production.puml` — Supabase Cloud (ручной деплой через Supabase CLI), `4-deployment-local.puml` — MacBook: локальный стек Supabase в Docker, `dev:start` и Cloudflare Quick Tunnel. Имена в `@startuml` — `deployment-production` и `deployment-local`.
- Переменные окружения и файлы с секретами на диаграммах не показываем: ни контейнером, ни компонентом, ни стрелкой.
- Component-диаграмма разделена по сценариям: `3-component.puml` — обзор (функция `telegram-webhook`, `telegramWebhookRouter`, use case'ы, `telegramApiClient`; без presenter'ов, клиентов данных и их внешних сервисов), срезы `3-component-convert.puml`, `3-component-weather.puml`, `3-component-duck.puml`, `3-component-joke.puml`, `3-component-dog.puml`, `3-component-translate.puml`, `3-component-simple-replies.puml` (`/start` и ответ по умолчанию), а также служебные функции `3-component-set-webhook.puml` и `3-component-health.puml`. Имя в `@startuml` — `component`, `component-convert` и т. д. Новый сценарий — новый срез `3-component-<сценарий>.puml` и ссылка на него в описании use case на обзоре и в `README.md`. Общие компоненты (роутер, `telegramApiClient`) повторяются на срезах, при их изменении правим все файлы.
- **Весь текст в диаграммах — на английском**: заголовки, названия, описания, подписи стрелок.
- После изменения `.puml` проверить синтаксис: `plantuml -checkonly docs/c4/*.puml`. Чтобы посмотреть на картинку, рендерить во временную папку по абсолютному пути (`plantuml -tpng -o /абсолютный/путь docs/c4/*.puml`), а не в `docs/c4/`: относительный путь в `-o` PlantUML считает от папки с `.puml`.

## Planned evolution

Что меняется дальше. Пока пункт не сделан, действуют правила выше.

- **Хранилище данных в Supabase.** Функции уже работают в Supabase, база в проекте есть, но бот её пока не использует. По правилам слоёв это новый внешний сервис: новый `...Client` в `adapters/`, ключи — поля `config` (если их не задаёт платформа), use case обращается к клиенту так же, как к остальным. Перед подключением: ТЗ на то, что храним, документация Supabase через Context7 и договорённость о новом пакете (`supabase-js`) в `deno.json` функции.
- **Инверсия зависимостей.** Presenter станет параметром `execute`, и временное исключение (use case импортирует свой presenter) уйдёт. Вместе с ним уйдёт правило «Без dependency inversion».

## Проверка

- После изменения кода: `deno fmt --check` и `deno lint` по изменённым файлам, `deno check index.ts` из папки каждой затронутой функции (`supabase/functions/<имя>`): так Deno видит её `deno.json`, а общий код из `supabase/src` проверяется через её импорты.
- Поведение проверяем на подменённом `fetch`, а не на живом боте: тестовый скрипт во временной папке заменяет `globalThis.fetch`, импортирует `supabase/functions/<имя>/index.ts` и вызывает его `default.fetch(new Request(...))`. Запуск — `deno run --config supabase/functions/<имя>/deno.json -A <скрипт>` с фиктивными переменными в команде (`TELEGRAM_TOKEN=t WEBHOOK_SECRET=s WEATHER_API_KEY=k PUBLIC_URL=https://example.test SUPABASE_URL=http://localhost:54321 SUPABASE_PUBLISHABLE_KEY=x`), а не с `supabase/functions/.env` с настоящими секретами.
- `health` проверяем вызовом без сети: `GET` → `200 { status: "ok" }`, `POST` → `405`.
- Живой вызов `set-webhook` (и `deno task dev:webhook`, `dev:start`) меняет вебхук бота, чей токен в `.env`: перед ним убедиться, что там токен dev-бота (`getMe` показывает имя бота, токен не выводить).
