# DuckSuperQuackBot: архитектура бота

Эти правила относятся ко всему проекту. Здесь Telegram-бот на Node.js и Hono: апдейты приходят через вебхук на HTTP-сервер. Структура и имена повторяют конспект урока «w01-12 Бот на Hono, три слоя». Каждое изменение и каждая новая функция следуют правилам ниже.

## Архитектура: урезанная чистая архитектура из трёх слоёв

```
DuckSuperQuackBot/
├── AGENTS.md
├── README.md                              описание бота, команды, ручная проверка, запуск и деплой
├── package.json
├── pnpm-lock.yaml
├── render.yaml                            Blueprint для Render: сборка, запуск, health check, фильтр деплоя
├── .env.example                           шаблон переменных окружения; .env и .env.local — в .gitignore
├── .gitignore
├── .claude/                               настройки Claude Code (settings.json) и скилл skills/design-new-feature
├── docs/                                  specs/ (ТЗ), use-cases/user/ и c4/ (.puml), screenshots/dialog.png
└── src/
    ├── index.mjs                          точка входа: проверка конфигурации, serve + setWebhook
    ├── config.mjs                         config: настройки из переменных окружения, findMissing()
    ├── presentation/
    │   ├── http-app.mjs                       httpApp: Hono-приложение, подключает роутеры, 404
    │   ├── telegram-webhook-router.mjs        telegramWebhookRouter: POST /webhook
    │   ├── health-router.mjs                  healthRouter: GET / → 200 { status: "ok" }
    │   ├── start-presenter.mjs                startPresenter: greeting(firstName) → текст
    │   ├── get-weather-presenter.mjs          getWeatherPresenter: currentWeather, cityMissing, cityTooLong, cityNotFound, unavailable → текст
    │   ├── convert-currency-presenter.mjs     convertCurrencyPresenter: converted, invalidRequest, tooLarge, unknownCurrency, unavailable → текст
    │   ├── get-duck-photo-presenter.mjs       getDuckPhotoPresenter: caption, unavailable → текст
    │   ├── get-joke-presenter.mjs             getJokePresenter: joke, invalidRequest, notFound, unavailable → текст
    │   ├── get-dog-photo-presenter.mjs        getDogPhotoPresenter: unavailable, photoNotSent → текст
    │   ├── translate-text-presenter.mjs       translateTextPresenter: translated, textMissing, textTooLong, notRussian, unavailable → текст
    │   └── unknown-command-presenter.mjs      unknownCommandPresenter: commandList() → текст
    ├── application/
    │   ├── start-use-case.mjs                 startUseCase: execute({ chatId, replyToMessageId, firstName })
    │   ├── get-weather-use-case.mjs           getWeatherUseCase: execute({ chatId, replyToMessageId, city })
    │   ├── convert-currency-use-case.mjs      convertCurrencyUseCase: execute({ chatId, replyToMessageId, amount, fromCurrency, toCurrency })
    │   ├── get-duck-photo-use-case.mjs        getDuckPhotoUseCase: execute({ chatId, replyToMessageId })
    │   ├── get-joke-use-case.mjs              getJokeUseCase: execute({ chatId, replyToMessageId, category })
    │   ├── get-dog-photo-use-case.mjs         getDogPhotoUseCase: execute({ chatId, replyToMessageId })
    │   ├── translate-text-use-case.mjs        translateTextUseCase: execute({ chatId, replyToMessageId, text })
    │   └── unknown-command-use-case.mjs       unknownCommandUseCase: execute({ chatId, replyToMessageId })
    └── adapters/
        ├── weather-api-client.mjs             weatherApiClient: getCurrentWeather(city, language)
        ├── frankfurter-api-client.mjs         frankfurterApiClient: getRate(base, quote)
        ├── duck-api-client.mjs                duckApiClient: getRandomPhotoUrl()
        ├── joke-api-client.mjs                jokeApiClient: getJoke(category, safeMode)
        ├── dog-api-client.mjs                 dogApiClient: getRandomPhotoUrl()
        ├── workers-ai-client.mjs              workersAiClient: translate(text)
        └── telegram-api-client.mjs            telegramApiClient: getUpdates, sendMessage, sendPhoto, setWebhook
```

Presentation — это primary (driving) адаптеры: то, что «пинает» приложение. Раньше пинал таймер polling'а, теперь пинает Hono. При смене фреймворка меняется только presentation, `application/` и `adapters/` остаются прежними.

### Слои

| Слой | Папка | Отвечает за | Импортирует | Не знает про |
|---|---|---|---|---|
| Presentation | `src/presentation/` | HTTP: приложение Hono, роутеры, маршруты, коды ответов; разбор апдейта Telegram в значения нужных типов; presenter'ы с текстами ответов | use case'ы из application, соседние файлы presentation, `config` | adapters, `fetch`, бизнес-правила |
| Application | `src/application/` | сценарии бота: бизнес-правила, выбор исхода, кому и в каком порядке отправить ответ | клиенты из adapters; **временно** свой `...Presenter` из presentation | HTTP, Hono, формат Telegram, тексты ответов |
| Adapters | `src/adapters/` | разговор с внешними сервисами: адрес, ключ, формат запроса, статусы, тайм-ауты | `config` | use case'ы, presenter'ы, тексты для пользователя |

`index.mjs` и `config.mjs` — не слои. `index.mjs` — точка сборки, `config.mjs` — общий объект настроек: его импортирует тот, кому нужно значение.

### Направление зависимостей

**Только сверху вниз: presentation → application → adapters.**

- Слой импортирует только слой ровно под собой. Presentation не обращается к adapters напрямую.
- Нижний слой ничего не знает о верхних и ничего из них не импортирует. **Единственное временное исключение: use case импортирует свой `...Presenter` из presentation** и вызывает его, чтобы получить текст ответа. Presenter — чистые функции: берёт смысл (`converted({...})`, `unavailable()`), возвращает строку, ничего не импортирует из application и adapters и не ходит в сеть. Исключение уйдёт с введением инверсии зависимостей: presenter станет параметром `execute`. Других импортов снизу вверх не заводим.
- Импорты внутри одного слоя разрешены: `http-app.mjs` подключает роутеры из соседних файлов `presentation/`. Правило выше запрещает только прыжки через слой и импорты снизу вверх.
- Код лежит в `src/`: три папки слоёв, `index.mjs` и `config.mjs`. В корне — `package.json`, `pnpm-lock.yaml`, `render.yaml`, `.env.example`, `.gitignore`, документация (`README.md`, `AGENTS.md`, `docs/`) и настройки Claude Code (`.claude/`).
- `index.mjs` — не слой, а точка сборки: импортирует `config`, `httpApp` из presentation и `telegramApiClient` из adapters, проверяет конфигурацию, запускает сервер и регистрирует вебхук.
- **Без dependency inversion.** Никаких интерфейсов, портов, передачи зависимостей параметрами или фабрик. Верхний слой импортирует нижний объект по имени и вызывает его напрямую.

### Объекты, а не классы

- **Классы не используем.** Каждый модуль слоя экспортирует один объект как `export const`. В application и adapters это объектный литерал. В presentation роутер и приложение — объект Hono (`export const httpApp = new Hono()`, `export const telegramWebhookRouter = new Hono()`), маршруты на нём объявляются в том же файле; presenter — объектный литерал.
- Состояние и настройки (например, `baseUrl`) хранятся полями объекта.
- В адаптере методы обращаются к своему объекту через `this` (`this.baseUrl`), как в конспекте. Это работает, потому что их всегда вызывают через объект: `telegramApiClient.sendMessage(...)`.
- Если метод передаётся как колбэк без объекта (`array.map(obj.method)`, `setInterval(obj.method, ...)`), `this` в нём будет `undefined`. В таком методе обращаемся к объекту по имени (`telegramApiClient.baseUrl`).
- Модуль при импорте может создать объект Hono и объявить маршруты, но не запускает сервер и не ходит в сеть. Запуск — только в `index.mjs`.

### Ответственность слоёв (separation of concerns)

**Adapters** — единственное место, которое знает, как разговаривать с внешними системами (Telegram Bot API, WeatherAPI.com, Frankfurter, random-d.uk, JokeAPI, Dog CEO, Cloudflare Workers AI); один клиент на один сервис:
- адрес API и токен, имена методов, `secret_token`, тело запроса и заголовки;
- методы принимают простые значения и сами собирают формат Telegram (`sendMessage(chatId, text, replyToMessageId)` → `{ chat_id, text, reply_parameters: { message_id } }`; без `replyToMessageId` поля `reply_parameters` в запросе нет);
- `sendPhoto(chatId, photoUrl, caption, replyToMessageId)`: подпись необязательна, при `caption === null` поля `caption` в запросе нет (у `/duck` подпись есть, у `/dog` нет);
- `getUpdates(offset)` — для polling, сейчас не используется: при включённом вебхуке Telegram его не обслуживает;
- `setWebhook(webhookUrl)` получает URL параметром и возвращает ответ Telegram целиком (`{ ok, result, description }`): кому интересно, тот сам сделает `await`. При сетевой ошибке или тайм-ауте бросает исключение.

**Application** — логика бота (сценарий):
- решает, **что произошло** (запрос некорректен, сумма слишком большая, валюта неизвестна, сервис недоступен, успех), вызывает соответствующий метод своего presenter и отправляет полученный текст через `telegramApiClient`; сценарий (кому, сколько сообщений, в каком порядке) остаётся в use case;
- **не знает текстов ответов**, эмодзи, формата чисел и подсказок команд: всё это в presenter;
- получает уже разобранные данные нужных типов (`{ chatId }`, `{ chatId, city }`, `{ chatId, amount, fromCurrency, toCurrency }`, где `amount` — число), а не сырой апдейт Telegram и не строку команды; отсутствующее или неразобранное значение приходит как `null`;
- проверяет бизнес-правила (сумма больше нуля и не больше `maxAmount`, длина города в символах Unicode, валюта известна сервису, категория шутки — одно слово из латинских букв, текст для перевода не длиннее 500 символов Unicode и с русской буквой) и на `null` сам выбирает ответ: вызывающей стороне не доверяет и проверяет правила, даже если presentation их уже отсёк;
- один сценарий — один use case; новую команду добавляем в два места: пример в приветствие `startPresenter` и строку в список команд `unknownCommandPresenter` (`/start` в этот список не входит);
- не знает про HTTP, Hono, `fetch`, формат Telegram и расписание.

**Presentation** — как к нам стучатся снаружи:
- Hono-приложение, роутеры, маршруты, коды ответов, адреса и порты;
- `telegramWebhookRouter` проверяет секрет, делит текст апдейта на команду (до первого пробела, без `@имя_бота`, в нижнем регистре) и аргумент (всё остальное: `argument` с одиночными пробелами и `rawArgument` без пробелов по краям, с переносами строк и пробелами внутри) и через `switch` выбирает use case;
- роутер разбирает аргумент в значения нужных типов: это формат вызывающей стороны, а не бизнес-правило. Разбор живёт в локальных (не экспортируемых) функциях `parse...` в конце файла роутера, а обработчик маршрута только вызывает их и use case. Не смог разобрать или значения нет — передаёт `null`, а не отвечает пользователю сам: use case вызывается всегда, тексты ответов только в presenter'ах, которые вызывает use case;
- аргумент `/convert` делится на сумму (первое слово), исходную валюту (второе) и целевую валюту (остальное). Сумма — число (`12,5` → `12.5`, `-5` → `-5`: знак разбирается, а запрет отрицательных — бизнес-правило), коды валют — три латинские буквы в верхнем регистре. Лишние слова попадают в целевую валюту и дают `null`;
- для `/weather` пустой аргумент — `null`;
- для `/translate` роутер передаёт `rawArgument` как `text`: переносы строк и пробелы внутри сохраняются (ТЗ `06-translate.md`, FR-2.5), пустой — `null`. Длину и русскую букву проверяет `translateTextUseCase`;
- для `/joke` роутер передаёт весь текст после команды как `category` (`argument`, пробелы схлопнуты до одного); пустой — `null` (шутка из любой категории). Категорию роутер не проверяет: правило «одно слово из латинских букв» — бизнесовое, его проверяет `getJokeUseCase`, как длину города проверяет `getWeatherUseCase`;
- для `/start` роутер передаёт имя отправителя (`from.first_name`); если сообщение отправлено от имени группы или канала (есть `sender_chat`) или имени нет, передаёт `null`;
- неизвестная команда и обычный текст идут в `unknownCommandUseCase`;
- роутер вызывает только use case, presenter'ы не вызывает;
- `healthRouter` отвечает `200 { status: "ok" }` сам, без use case'а: это служебный маршрут, а не сценарий бота;
- **presenter** (`...Presenter`) — единственное место с текстами ответов бота, эмодзи, форматом чисел и подсказками формата команд (русский текст из ТЗ); один presenter на один use case, объект с методами по исходам. Методы обращаются к своему объекту по имени (`convertCurrencyPresenter.formatHint`).

### Именование

| Слой | Объект (camelCase) | Файл (kebab-case) |
|---|---|---|
| Presentation, приложение | `httpApp` | `http-app.mjs` |
| Presentation, роутер | `telegramWebhookRouter`, `healthRouter` | `telegram-webhook-router.mjs`, `health-router.mjs` |
| Presentation, presenter | `convertCurrencyPresenter` | `convert-currency-presenter.mjs` |
| Adapters | `telegramApiClient` | `telegram-api-client.mjs` |

Суффиксы ролей: `...Router` для роутеров Hono в presentation, `...Presenter` для текстов ответов в presentation, `...UseCase` в application, `...Client` в adapters. Главный метод use case — `execute`. Один объект — один файл. Имена папок слоёв: `presentation`, `application`, `adapters`.

Имя use case одинаково на use case диаграмме, на C4 и в коде: `UC_ConvertCurrency` ↔ `uc-convert-currency.puml` ↔ `convertCurrencyUseCase` ↔ `convert-currency-use-case.mjs`. Presenter называется так же, как его use case: `convertCurrencyUseCase` ↔ `convertCurrencyPresenter`. Если use case уже есть в коде, под код переименовывается диаграмма; для нового сценария имя задаёт use case диаграмма.

### Куда класть новое

- Новый сценарий поведения бота → новый `...UseCase` в `application/` с методом `execute` и парный `...Presenter` в `presentation/` с текстами ответов.
- Новый внешний сервис (другой API, файл, база) → новый `...Client` в `adapters/`.
- Новые HTTP-маршруты → новый `...Router` в `presentation/` (`new Hono()` с маршрутами), подключается в `http-app.mjs` через `httpApp.route(префикс, роутер)`. Внутри роутера пути добавляются сегментами.
- Новая низкоуровневая деталь общения с Telegram (endpoint, content type, JSON, форматирование) → метод `telegramApiClient`. Use case передаёт смысл, а адаптер собирает формат Telegram.

## Работа с Telegram Bot API

- Каждый метод адаптера сам делает свой `fetch`: `getUpdates` — `GET` с `offset` в query, `sendMessage`, `sendPhoto` и `setWebhook` — `POST` с JSON-телом (`Content-Type: application/json`).
- У каждого запроса к Telegram есть тайм-аут: `AbortSignal.timeout(this.timeoutMs)`, `timeoutMs: 10000`. Больше, чем у клиентов данных (кроме Workers AI): в `sendPhoto` Telegram сам скачивает картинку.
- Ответ Telegram на `data.ok` не проверяем и ошибку не бросаем, как в конспекте. Исключение — `sendPhoto`: картинку по ссылке скачивает Telegram и может отказать, поэтому при `!response.ok` метод бросает исключение. `setWebhook` возвращает ответ целиком: `index.mjs` выводит его, и `ok: false` видно в консоли. Ответ `ok: false` на `sendMessage` сейчас не виден нигде; сетевая ошибка или тайм-аут `sendMessage` бросает исключение, его ловит роутер (см. «HTTP-маршруты и вебхук»).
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
- Use case ловит исключение адаптера, пишет `error.message` в консоль и отвечает пользователю, что сервис недоступен. В `try` только запрос к API, без `sendMessage`. В `getDuckPhotoUseCase` в `try` есть ещё `sendPhoto`: для пользователя оба сбоя означают одно и то же. В `getDogPhotoUseCase` два `try` и два ответа (ТЗ `05-dog.md`): сбой Dog CEO — `unavailable`, отказ Telegram в `sendPhoto` — `photoNotSent`.
- Бизнес-правила ввода проверяет use case до запроса к API (формат разбирает presentation). Адаптер текст для пользователя не формирует.
- Константа лежит полем объекта в том слое, который отвечает за её смысл: бизнес-правила `maxAmount`, `language`, `maxCityLength`, `categoryPattern`, `safeMode`, `maxTextLength`, `russianLetterPattern` — в use case; отображение `resultDigits` и `formatHint` (у `/convert`, `/weather`, `/joke` и `/translate` свой; у `/joke` в нём список категорий) — в presenter; `baseUrl`, `timeoutMs` и `notFoundCode` — в адаптере, там же модель, инструкция с примерами и `minMaxTokens` у `workersAiClient`. Общего файла констант нет.

## HTTP-маршруты и вебхук

- `index.mjs` после старта сервера вызывает `telegramApiClient.setWebhook(webhookUrl)` и выводит результат. URL вебхука — `config.publicUrl` + `/telegram/webhook`. Если `setWebhook` бросил исключение, `index.mjs` пишет `setWebhook failed: <сообщение>` и сервер продолжает работать.
- `PUBLIC_URL` — публичный адрес сервиса без `/` в конце: на Render — `https://<сервис>.onrender.com`, локально — адрес Cloudflare Quick Tunnel. Адрес туннеля меняется при каждом запуске `pnpm run tunnel`: его нужно вписать в `PUBLIC_URL` в `.env.local` и перезапустить сервер.
- У Telegram один вебхук на бота, поэтому ботов два: продакшн-бот (токен в Secret File на Render) и отдельный dev-бот для локальной разработки (токен в `.env.local`). Локальный запуск ставит вебхук dev-боту и не трогает продакшн-бота на Render. Если запустить локально с продакшн-токеном, вебхук продакшн-бота перейдёт на туннель; вернуть его — перезапуском сервиса на Render.
- `telegramWebhookRouter` проверяет заголовок `X-Telegram-Bot-Api-Secret-Token`. Не совпал с `config.webhookSecret` — `401 { message: "Unauthorized" }`.
- После проверки секрета обработчик вебхука всегда отвечает Telegram `200 {}` (ТЗ 01, NFR-1): разбор апдейта и вызов use case обёрнуты в `try/catch`, ошибка пишется в консоль как `webhook: <сообщение>`. Так Telegram не присылает апдейт повторно и пользователь не получает дубль ответа; если Telegram недоступен, ответ пользователю теряется, след остаётся в логах.
- Роутер берёт `update.message`, а если его нет, `update.edited_message`: правка сообщения работает как новая команда. На исправленное сообщение бот отвечает реплаем (FR-1.4): роутер передаёт в use case `replyToMessageId` — id исправленного сообщения, для нового сообщения `null`. Use case передаёт его в `sendMessage` и `sendPhoto`.
- Новое сообщение без текста (стикер, фото) в личном чате (`chat.type === "private"`) роутер передаёт в `unknownCommandUseCase`.
- Остальные апдейты без текста (группы, правки, служебные события) роутер подтверждает пустым `{}` и не передаёт в use case.
- `GET /health` (`healthRouter`, подключён через `httpApp.route("/health", healthRouter)`) — `200 { status: "ok" }`. Показывает только, что сервис запущен: без секрета, без use case'а и без обращений к внешним сервисам. По нему Render проверяет сервис. `/health/` со слешем в конце и другие методы — `404`, кроме `HEAD /health`: его Hono обслуживает маршрутом `GET` и отвечает `200` без тела.
- Неизвестный путь — `404 { message: "Not Found ☕", code: "404" }` из `http-app.mjs`.
- Порядок локального запуска: `pnpm run tunnel` → адрес туннеля в `PUBLIC_URL` в `.env.local` → `pnpm start`. Порт — `process.env.PORT`, по умолчанию `3002`; на Render порт задаёт Render.

## Код

- ES-модули `.mjs`, Node.js 20.19+ (`@hono/node-server` требует 20+, флаг `--env-file-if-exists` в `pnpm start` появился в 20.19.0; встроенный `fetch`, top-level `await`). На Render — Node.js 24 (`NODE_VERSION` в `render.yaml`).
- Менеджер пакетов — pnpm, lock-файл — `pnpm-lock.yaml`. `package-lock.json` не заводим.
- Зависимости: только `hono` и `@hono/node-server`. Новые npm-пакеты — только по договорённости.
- Комментариев в коде не пишем. Что делает слой и чего он не знает, описано в этом файле. Исключение — короткий комментарий в одну строку над каждой локальной функцией `parse...` в роутере: что она возвращает и когда `null`.

## Конфигурация и секреты

- Настройки из переменных окружения собирает один объект `config` в `src/config.mjs`: `telegramToken` (`TELEGRAM_TOKEN`), `webhookSecret` (`WEBHOOK_SECRET`), `weatherApiKey` (`WEATHER_API_KEY`), `publicUrl` (`PUBLIC_URL`), `cloudflareAccountId` (`CLOUDFLARE_ACCOUNT_ID`), `cloudflareApiToken` (`CLOUDFLARE_API_TOKEN`). Слои импортируют его как `../config.mjs` и читают поля (`config.telegramToken`); `process.env` напрямую читает только `index.mjs` для `PORT`.
- Все поля `config` обязательны. `config.findMissing()` проходит по полям объекта и возвращает имена пустых переменных (`telegramToken` → `TELEGRAM_TOKEN`); проверяется только наличие. Если что-то не задано, `index.mjs` пишет, каких переменных нет, и завершает процесс с кодом 1 до запуска сервера. Необязательную переменную в `config` закомментировать (`//`): тогда её не проверяют.
- Локально переменные лежат в `.env` и `.env.local`: `pnpm start` загружает оба через `--env-file-if-exists`, значения из `.env.local` перекрывают `.env`. Шаблон с пояснениями — `.env.example`, в нём имена переменных без секретов. На Render — Secret File `.env` (см. «Деплой»).
- Новая переменная → поле в `config`, строка в `.env.example`, значение в `.env.local` и в Secret File на Render.
- `config.weatherApiKey` читает только `weatherApiClient`. Ключ уходит в адресе запроса, поэтому адрес в консоль не выводим.
- `config.cloudflareAccountId` и `config.cloudflareApiToken` читает только `workersAiClient`. Идентификатор аккаунта уходит в адресе запроса, поэтому адрес в консоль не выводим.
- `config.telegramToken` читает только `telegramApiClient`. `config.webhookSecret` — адаптер (отправить в `setWebhook`) и `telegramWebhookRouter` (проверить заголовок).
- `.env` и `.env.local` в `.gitignore`. **Никогда не коммитить** их и не вписывать токен или секрет в код.

## Деплой

- Бот работает на Render как web service по Blueprint `render.yaml` в корне репозитория: тариф free, Node.js 24 (`NODE_VERSION`). Деплой запускается автоматически при push в ветку, к которой подключён Blueprint (сейчас `week2`).
- Сборка — `pnpm install --frozen-lockfile`: если `pnpm-lock.yaml` не совпадает с `package.json`, сборка падает. Запуск — `node --env-file=/etc/secrets/.env src/index.mjs`.
- Секреты лежат в Secret File `.env` на Render и в репозиторий не попадают. Переменные с `sync: false` в `render.yaml` — только объявления, без значений.
- `healthCheckPath: /health`: Render проверяет сервис по HTTP. Новая версия получает трафик, только когда проходит проверку; если работающий сервис не отвечает на проверки 60 секунд, Render его перезапускает.
- `buildFilter.ignoredPaths`: изменения только в `docs/**`, `*.md` в корне, `.claude/**`, `.env.example` и `.gitignore` деплой не запускают. Новый файл, который не нужен для работы бота, добавляем в `ignoredPaths`.

## Диаграммы

- C4-диаграммы лежат в `docs/c4/` в формате PlantUML: context, container, component, deployment. Картинки диаграмм (PNG, SVG) в репозитории не храним: в `docs/c4/` и `docs/use-cases/` лежат только `.puml`. Единственная картинка в `docs/` — скриншот диалога `docs/screenshots/dialog.png` для README: он не рендерится из `.puml`.
- Context, container и component показывают продакшн-схему: Telegram доставляет вебхук приложению напрямую. Deployment разделена на две: `4-deployment-production.puml` — Render (сборка из GitHub при push), `4-deployment-local.puml` — MacBook и Cloudflare Quick Tunnel для разработки. Имена в `@startuml` — `deployment-production` и `deployment-local`.
- Переменные окружения и файлы с секретами на диаграммах не показываем: ни контейнером, ни компонентом, ни стрелкой.
- Component-диаграмма разделена по сценариям: `3-component.puml` — обзор (вход, `httpApp`, роутеры `telegramWebhookRouter` и `healthRouter`, use case'ы, `telegramApiClient`, Render как источник `GET /health`; без presenter'ов, клиентов данных и их внешних сервисов), срезы `3-component-convert.puml`, `3-component-weather.puml`, `3-component-duck.puml`, `3-component-joke.puml`, `3-component-dog.puml`, `3-component-translate.puml`, `3-component-simple-replies.puml` (`/start` и ответ по умолчанию). Имя в `@startuml` — `component`, `component-convert` и т. д. Новый сценарий — новый срез `3-component-<сценарий>.puml` и ссылка на него в описании use case на обзоре и в `README.md`. Общие компоненты (роутер, `telegramApiClient`) повторяются на срезах, при их изменении правим все файлы.
- **Весь текст в диаграммах — на английском**: заголовки, названия, описания, подписи стрелок.
- После изменения `.puml` проверить синтаксис: `plantuml -checkonly docs/c4/*.puml`. Чтобы посмотреть на картинку, рендерить во временную папку по абсолютному пути (`plantuml -tpng -o /абсолютный/путь docs/c4/*.puml`), а не в `docs/c4/`: относительный путь в `-o` PlantUML считает от папки с `.puml`.

## Planned evolution

Что меняется дальше. Пока пункт не сделан, действуют правила выше.

- **Supabase.** Бот получит хранилище данных в Supabase. По правилам слоёв это новый внешний сервис: новый `...Client` в `adapters/`, ключи — новые поля `config` и строки в `.env.example`, use case обращается к клиенту так же, как к остальным. Перед подключением: ТЗ на то, что храним, документация Supabase через Context7 и договорённость о новом npm-пакете (сейчас разрешены только `hono` и `@hono/node-server`).
- **Инверсия зависимостей.** Presenter станет параметром `execute`, и временное исключение (use case импортирует свой presenter) уйдёт. Вместе с ним уйдёт правило «Без dependency inversion».

## Проверка

- `node --check` для каждого изменённого файла.
- Поведение проверяем на подменённом `fetch` (`node --import <stub>.mjs <запуск>.mjs`), а не на живом боте: настоящий запуск вызывает `setWebhook` и отправляет сообщения в чаты.
- Тестовый запуск — на другом порту через `PORT=3199` (порт 3002 может быть занят живым сервером).
- Для тестового запуска нужны переменные окружения, иначе `config.findMissing()` остановит его: задаём фиктивные значения в команде (`TELEGRAM_TOKEN=t WEBHOOK_SECRET=s WEATHER_API_KEY=k PUBLIC_URL=https://example.test CLOUDFLARE_ACCOUNT_ID=acc CLOUDFLARE_API_TOKEN=tok`), а не берём `.env.local` с настоящими секретами.
- Маршруты без сети проверяем через `httpApp.request(...)`: `GET /health` → `200 { status: "ok" }`.
