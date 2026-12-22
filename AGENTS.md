# Архитектура Telegram-бота home_bot (Supabase Edge Functions, Postgres)

Бот отвечает на `/start`, `/convert`, `/weather`, `/joke`, `/dog`, `/fact`, на всё остальное показывает список команд.
Всю текстовую переписку бот сохраняет в базу (журнал), API админки её отдаёт. Сама админка — отдельный репозиторий
[admin_front](https://github.com/IharAhiyevich/admin_front); контракт между ними — `docs/api/admin-api.md`.
Платформа — Supabase Edge Functions (Deno, TypeScript). Общий код лежит в `supabase/src`, функции —
в `supabase/functions`. Требования: `docs/specs/` (`01-currency-exchange.md`, `02-weather.md`, `03-joke.md`, `04-dog.md`, `05-message-log.md`,
`06-admin-chat-history.md`, `07-fact.md` — задание со звёздочкой, `08-dog-breed.md` — своя доработка `/dog`); сценарии: `docs/use-cases/user/`,
`docs/use-cases/admin/`; архитектура: `docs/c4/`; схема базы: `docs/er-diagram.puml`; ручная проверка: таблица в `README.md`.

## Слои

| Слой | Папка | Что лежит | Может импортировать |
|---|---|---|---|
| Edge-функции (точки входа) | `supabase/functions/<имя>/index.ts` | Разбор HTTP-запроса (`Deno.serve`, метод, заголовки, JSON), ответ со статусом | `presentation`, `application`, `adapters`, `config` |
| presentation | `supabase/src/presentation/` | Primary (driving) адаптеры: роутер команд (синтаксис текстовых команд, разбор аргументов), presenter'ы (тексты ответов бота; статус и JSON ответов API), `admin-http.ts` (CORS, методы и вид ошибок API админки). `Deno.serve` здесь нет | `application` |
| application | `supabase/src/application/` | Use case'ы: бизнес-правила, вызов адаптеров; `reply-sender.ts` — отправка ответа и запись его в журнал | `adapters`; presenter'ы из `presentation` (временное исключение, см. ниже) |
| adapters | `supabase/src/adapters/` | Secondary (driven) адаптеры: HTTP-клиенты внешних API (URL, query, JSON, коды ошибок) и клиент базы (`message-log-client.ts`) | `config` |
| конфигурация | `supabase/src/config.ts` | Единственное место, где читается `Deno.env` | — |

## Правило зависимостей
Нарушение любого пункта — ошибка, даже если код работает.

1. **Зависимости идут только сверху вниз:** `Edge-функция → presentation → application → adapters`.
   Адаптеры не импортируют ни `application`, ни `presentation`. HTTP-сервер (`Deno.serve`) есть только
   в `supabase/functions`; веб-фреймворков нет ни в одном слое. Единственная внешняя зависимость — `supabase-js`, и только в адаптере базы.
2. **Временное исключение `application → presentation`:** use case импортирует **только свой presenter**
   (`show-joke-use-case.ts` → `../presentation/show-joke-presenter.ts`), чтобы взять у него строку ответа
   и тип результата. Импортировать из `presentation` что-то ещё (роутер, чужой presenter) запрещено.
   Строка импорта помечается комментарием `Temporary exception application → presentation`.
   Исключение уберём по плану из раздела «Planned evolution».
3. **Проверка перед коммитом:** `deno task check` — проверка типов всех функций и `scripts/check-layers.ts`
   (use case импортирует из presentation только presenter со своим именем; адаптеры не смотрят вверх;
   presenter не импортирует adapters, а из application — только типы; `supabase-js` и `database.types.ts` — только в adapters; в application нет текстов для пользователя; `Deno.serve`
   только в функциях). Команда ничего не выводит, кроме строк `Check`, и завершается с кодом 0.

## Обязанности слоёв

- **Разбор HTTP — только в Edge-функции.** `telegram-webhook` проверяет `X-Telegram-Bot-Api-Secret-Token`
  (иначе 401), читает JSON, пропускает update без `message`, маппит `message` →
  `{chatId, messageId, sentAt, text, firstName, lastName, username}`
  и вызывает `telegramMessageRouter.route`. Всегда отвечает Telegram 200.
- **Парсинг команды — только в presentation** (`telegram-message-router.ts`): первое слово, регистр, `@имя_бота`,
  лишние пробелы, раскладка аргументов по полям, строка → число. В use case приходит типизированный вход
  (`{chatId, amount: 12.5, from, to}`), а не строка команды. Кривой ввод передаётся как пустые поля или `NaN`:
  решает use case.
- **Use case проверяет смысл** (сумма > 0, код валюты — три буквы, город не пустой, категория — одно слово),
  вызывает адаптер, собирает результат `{status, ...данные}`, получает у presenter'а строку и отправляет её
  через `replySender` (не через `telegramApiClient` напрямую, иначе ответ не попадёт в журнал). Текстов для пользователя, эмодзи и форматирования чисел в use case нет.
- **Presenter только возвращает строки.** Метод `present(result)` превращает результат use case в текст:
  формулировки, эмодзи, форматирование чисел, подсказки формата команд. Presenter ничего не импортирует
  из `adapters`, из `application` — только `import type`, ничего не отправляет и не вызывает внешних сервисов.
- **Адаптер не бросает исключений наружу.** Возвращает `{status: "ok", ...}` или статус ошибки
  (`unavailable`, `not-found`, `city-not-found`, `unknown-currency`, `failed`), таймаут запроса 5 с
  (Telegram — 10 с). `fetch` не бросает исключение на 404/503, поэтому статус ответа проверяется через
  `response.ok`. Все детали внешних API (endpoint'ы, поля JSON, коды ошибок) — только в адаптере.
- **Use case'ы админки** (`getDialogsUseCase`, `getMessagesUseCase`) ничего не отправляют и не знают о presenter'ах: возвращают
  результат, Edge-функция отдаёт его presenter'у, а тот возвращает `{status, body}`. Исключение
  `application → presentation` на них не распространяется, тип результата объявлен в use case.
- **Новая команда** = адаптер (если нужен внешний сервис) + use case + presenter + одна строка в `commandRoutes`
  роутера + строка в `show-commands-presenter.ts` и `start-presenter.ts` + спецификация, use case диаграмма,
  диаграмма компонентов, строки в таблице ручной проверки `README.md`. Новая Edge-функция = папка
  `supabase/functions/<имя>/index.ts` + запись `[functions.<имя>]` в `supabase/config.toml`.

## Именование presenter'ов

- У каждого use case свой presenter. Имя файла — имя use case, где `-use-case` заменено на `-presenter`:
  `show-joke-use-case.ts` → `show-joke-presenter.ts`. Объект — то же имя в camelCase: `showJokePresenter`.
- Presenter'ы лежат в `supabase/src/presentation/`.
- Единственный публичный метод — `present(result)`; `result` — то, что получил use case (`{status, ...}`).
- Presenter API админки возвращает не строку, а `{status, body}`.
- Тип результата use case'а бота (`ShowJokeResult` и т. п.) объявлен в файле presenter'а, use case берёт его оттуда вместе
  с presenter'ом (часть временного исключения). Когда исключение уберём, тип переедет в use case.
  Типы ответов внешних API объявлены в своих адаптерах.

## Стиль кода

- TypeScript под Deno, импорты относительные с расширением `.ts`. Внешний пакет один — `supabase-js`, версия
  указана точно в импорте адаптера.
- Объекты-литералы, без классов и без DI: модуль импортирует нужные объекты напрямую.
- Один экспортируемый объект на файл (плюс его типы), имена файлов в kebab-case
  (`dog-api-client.ts` → `dogApiClient`).
- Комментарии в коде на английском, тексты бота на русском.

## Решения дизайн-ревью (то, чего нет в спецификациях)

### /joke (`docs/specs/03-joke.md`)
- Всё, что пользователь написал после команды, роутер передаёт в use case одной строкой `category`.
  Use case: пусто → `Any`; есть пробел → `invalid-request` («Не понял запрос»); не одно слово из латинских
  букв (`foo-bar`, `Pun,Spooky`) → `category-not-found` **без запроса к сервису**. Запятая запрещена,
  потому что JokeAPI читает `Pun,Spooky` как две категории.
- JokeAPI отвечает HTTP 400, `error: true`, `code: 106` и на неизвестную категорию (`foo`), и на категорию
  без безопасных шуток (`Dark` в `safe-mode`). Адаптер превращает код 106 в `not-found` → «Не нашёл шуток
  в категории». Любой другой ответ с ошибкой, не 2xx, сеть, таймаут, неизвестный `type` → `unavailable`.
- Категорию проверяет сервис, а не список в коде. В ответе об ошибке категория показывается так, как её написал
  пользователь.
- **Отступление от ТЗ 03:** к ответу «Не нашёл шуток в категории» после подсказки формата добавлена строка
  `Категории: Any, Misc, Programming, Pun, Spooky, Christmas`, чтобы пользователь видел, что можно выбрать.
  Список — знание об API, поэтому он лежит в адаптере (`jokeApiClient.categories`, без `Dark`: в `safe-mode`
  в ней нет шуток); use case кладёт его в результат `category-not-found`, presenter форматирует.

### /dog (`docs/specs/04-dog.md` + своя доработка `docs/specs/08-dog-breed.md`)
- Спецификация 08 меняет ТЗ 04: `/dog <порода>` (до двух слов латиницей, как в Dog CEO: `husky`,
  `hound afghan`) и подпись `🐶 <порода>` под фото. Поэтому `/dog пожалуйста` теперь отвечает
  «Не нашёл породу» (AC-4 из 04 заменён AC-8 из 08). Выданный файл 04 не правим, изменения описаны в 08.
- **Отправку фото решает use case** `showDogUseCase`: успешный ответ — сама картинка через
  `replySender.sendPhoto(chatId, imageUrl, caption)` (Telegram сам скачивает её по адресу).
  Подпись — строка от `showDogPresenter.present({status: "ok", breed})`; если порода неизвестна — без подписи.
- Больше двух слов → `invalid-request`; слово не латиницей → `breed-not-found` **без запроса к сервису**.
- Порода для подписи берётся из адреса картинки (`.../breeds/hound-afghan/...` → `hound afghan`) в адаптере.
- Dog CEO отвечает 404 и на неизвестную породу (`Breed not found …`), и на неверный адрес (`Not found`).
  Адаптер различает их по тексту: первое → `breed-not-found`, второе → `unavailable`.
- Ошибки различаются по месту сбоя: Dog CEO (не 2xx, `status` не `success`, нет адреса, сеть, таймаут) →
  «Сервис с фото собак сейчас недоступен»; Telegram ответил `ok: false` на `sendPhoto` →
  «Не получилось отправить фото».

### /fact (`docs/specs/07-fact.md`, задание со звёздочкой)
- Спецификацию написали сами по образцу 03 и 04. Слова после команды игнорируются.
- Адаптер всегда запрашивает `?language=en`: без параметра сервис иногда отдаёт факты на немецком.
- Ошибка одна — «Сервис фактов сейчас недоступен»: не 2xx (неверный путь — 404 простым текстом, не JSON),
  ответ не JSON, нет непустого поля `text`, сеть, таймаут.

### /weather (`docs/specs/02-weather.md`)
- Источник погоды — **Open-Meteo**, без ключа: `WEATHER_API_KEY` бот не использует. Замена прежнего источника
  описана в самой спецификации (что было и что стало).
- Описание погоды на русском presenter строит по коду WMO (`weather_code`).

### Общие
- Отличие от прежних спецификаций, принятое в этом проекте:
  - бот не «ждёт аргументов» после команды без них (это было в неделе 1): `/weather` без города сразу отвечает
    подсказкой формата, следующее сообщение обрабатывается как обычное.
- Приветствие — как в FR-3 спецификации 07, список команд в ответе по умолчанию — как в FR-4 спецификации 08
  (с `/start` и дефисами).
- Сообщения без текста (стикер, фото) получают ответ по умолчанию; обновления без `message` (например,
  `edited_message`) игнорируются без ответа. Webhook всегда отвечает Telegram 200.
- Базовые адреса внешних API заданы в `config` и переопределяются переменными окружения
  (`JOKE_API_BASE_URL`, `DOG_API_BASE_URL`, `FACT_API_BASE_URL`, …). Это нужно для ручной проверки отказа сервиса
  («неверный адрес в настройках» из критериев приёмки).

### Журнал переписки (`docs/specs/05-message-log.md`)
- Входящее сохраняет `logUserMessageUseCase` до ответа, ответы — `replySender` после успешной отправки: номер и время
  сообщения берутся из ответа Telegram (время — в секундах).
- **FR-2.1 и AC-4 спорят** о стикерах: бот на них отвечает, но «в журнале ничего не появилось». Выбран AC-4:
  не сохраняются ни стикер, ни ответ на него (роутер передаёт `hasText: false`, `replySender.sendText(..., {log: false})`).
- Дубль ловит база: `UNIQUE (chat_id, message_id)` и `upsert` с `ignoreDuplicates`. На повторную доставку бот отвечает
  ещё раз, как и раньше; новый ответ — новое сообщение Telegram, поэтому в журнале он есть.
- Подпись под фото в журнал не пишется: по FR-2.2 там только `[фото] <адрес>`.
- Сбой базы (нет настроек, сеть, ошибка, таймаут 3 с) — запись в лог и обычный ответ. Поэтому `SUPABASE_URL`
  и `SUPABASE_SERVICE_ROLE_KEY` в `config` необязательные, а клиент создаётся при первом запросе.
- `/fact` и `/dog <порода>` из своих спецификаций сохраняются по тем же правилам.

### API админки (`docs/specs/06-admin-chat-history.md`)
- Контракт — `docs/api/admin-api.md`; меняется сначала он, потом код здесь и в `admin_front`.
- **Список диалогов — SQL-представление `dialogs`** (отдельная миграция): `DISTINCT ON (chat_id)` даёт последнее
  сообщение, имя берётся из последнего сообщения пользователя. `supabase-js` сам так сгруппировать не умеет, а
  прямое подключение `pg`-драйвером добавило бы вторую зависимость и пул соединений. Представление — запрос на чтение,
  не бизнес-логика; порядок и предел (1000) задаёт адаптер и use case.
- Пагинация — `range` + `count: "exact"`, порядок `sent_at desc, id desc` (в одну секунду бывает несколько сообщений).
  Страница за последней — не ошибка: PostgREST отвечает `PGRST103`, адаптер отдельно запрашивает количество.
- Повторы чтения в `supabase-js` выключены (`retry(false)`): иначе ошибка приходит через 7 секунд. Повторяет запрос админка.
- `chatId` и `id` в JSON — строки. Страницы — от новых к старым, разворачивает их фронтенд.
- API открыт всем (авторизации в спецификации нет), CORS — `*`. Перед реальным использованием нужен вход.

### Платформа
- Пять Edge-функций: `telegram-webhook`, `set-webhook`, `health`, `get-dialogs`, `get-messages`. У всех `verify_jwt = false`
  в `supabase/config.toml`: Telegram, проверяющий и админка вызывают их без JWT Supabase.
- `health` ничего не импортирует (ни `config`, ни секретов) и не ходит во внешние сервисы.
- `set-webhook` — точка входа, как прежний запуск сервера: сама вызывает `telegramApiClient.setWebhook`,
  без use case. Адрес — `<PUBLIC_URL>/functions/v1/telegram-webhook`; без `PUBLIC_URL` → 500. Повторный вызов
  безопасен. Функция открыта без JWT, но может только перерегистрировать webhook на тот же адрес.

## Файлы

### supabase/functions/
- `telegram-webhook/index.ts` — `POST`: секретный заголовок, JSON, `message` → `telegramMessageRouter.route`; другие методы → 405.
- `set-webhook/index.ts` — `GET|POST` → `{ok, webhookUrl, description}`, 200, 502 (Telegram отказал) или 500 (нет `PUBLIC_URL`);
  другие методы → 405, webhook не меняется. Токена и секрета в ответе нет.
- `get-dialogs/index.ts` — `GET` → список диалогов; `get-messages/index.ts` — `GET ?chatId=&page=` → страница сообщений
  (не число → `NaN`, решает use case). `OPTIONS` → 204, другие методы → 405 (`docs/api/admin-api.md`).
- `database.types.ts` — типы базы, создаёт `deno task dev:types`; руками не править.
- `health/index.ts` — `GET|HEAD` → 200 `{"status":"ok"}`; другие методы → 405.

### supabase/src/presentation/
- `telegram-message-router.ts` — `telegramMessageRouter.route({chatId, messageId, sentAt, text, firstName, lastName, username})`:
  сохраняет сообщение через `logUserMessageUseCase`, разбирает команду
  и выбирает маршрут в `commandRoutes`:
  - `/start` → `startUseCase.execute({chatId, firstName})`;
  - `/convert 12,5 eur rub` → `convertCurrencyUseCase.execute({chatId, amount: 12.5, from, to})`;
  - `/weather New York` → `getWeatherUseCase.execute({chatId, city: "New York"})`;
  - `/joke programming` → `showJokeUseCase.execute({chatId, category: "programming"})`;
  - `/dog hound afghan` → `showDogUseCase.execute({chatId, breed: "hound afghan"})`;
  - `/fact …` → `showFactUseCase.execute({chatId})` (слова после команды игнорируются);
  - всё остальное → `showCommandsUseCase.execute({chatId, hasText})`.
- Presenter'ы: `start-presenter.ts`, `show-commands-presenter.ts`, `convert-currency-presenter.ts`,
  `get-weather-presenter.ts`, `show-joke-presenter.ts`, `show-dog-presenter.ts`, `show-fact-presenter.ts`;
  API админки — `get-dialogs-presenter.ts` (начало сообщения до 100 символов), `get-messages-presenter.ts`.
- `admin-http.ts` — `adminHttp.handle(request, route)`: CORS во всех ответах, `OPTIONS`, 405, 500; `adminHttp.error(status, code, message)`.

### supabase/src/application/
- `start-use-case.ts` — приветствие с примерами всех команд (имя из профиля, если есть).
- `log-user-message-use-case.ts` — `execute(message)`: сохраняет входящее текстовое сообщение.
- `reply-sender.ts` — `replySender.sendText(chatId, text, {log?})`, `sendPhoto(chatId, url, caption?)`: отправка и запись в журнал.
- `get-dialogs-use-case.ts` — `execute()` → `ok {dialogs} | unavailable`.
- `get-messages-use-case.ts` — `execute({chatId?, page?})`, 5 на странице → `ok {messages, page, pageSize, total, totalPages} |
  invalid-page | invalid-chat-id | unavailable`.
- `show-commands-use-case.ts` — `execute({chatId, hasText})`: ответ по умолчанию со списком команд.
- `convert-currency-use-case.ts` — `execute({chatId, amount, from, to})`: сумма — конечное число > 0, коды —
  три буквы → `ok | invalid-request | unknown-currency | unavailable`.
- `get-weather-use-case.ts` — `execute({chatId, city})`: город не пустой → `ok | invalid-request | city-not-found | unavailable`.
- `show-joke-use-case.ts` — `execute({chatId, category})` → `ok | invalid-request | category-not-found (+ categories) | unavailable`.
- `show-dog-use-case.ts` — `execute({chatId, breed})`: фото с подписью через `sendPhoto`, иначе — текст
  (`invalid-request | breed-not-found | unavailable | photo-not-sent`).
- `show-fact-use-case.ts` — `execute({chatId})` → `ok {text} | unavailable`.

### supabase/src/adapters/
- `telegram-api-client.ts` — `telegramApiClient`: `sendMessage(chatId, text)`, `sendPhoto(chatId, photoUrl, caption?)` →
  `ok {messageId, sentAt} | failed`; `setWebhook(url)` (секрет из `config`) → ответ Telegram `{ok, description}`.
  URL с токеном в логи не пишется.
- `frankfurter-api-client.ts` — `getRate(from, to)`: `GET /v2/rate/{from}/{to}` → `ok {date, rate}` |
  `unknown-currency` (HTTP 422) | `unavailable`.
- `weather-api-client.ts` — `getCurrentWeather(city)`: Open-Meteo, геокодинг `GET /v1/search` + `GET /v1/forecast`
  → `ok {weather}` | `city-not-found` | `unavailable`.
- `joke-api-client.ts` — `categories` (категории с безопасными шутками), `getRandomJoke(category)`: `GET /joke/<категория>?safe-mode` →
  `ok {joke: {type: "single", text} | {type: "twopart", setup, delivery}}` | `not-found` (код 106) | `unavailable`.
- `dog-api-client.ts` — `getRandomImage({breed, subBreed}?)`: `GET /breeds/image/random` или
  `GET /breed/<порода>[/<подпорода>]/images/random` → `ok {imageUrl, breed}` | `breed-not-found` | `unavailable`.
- `fact-api-client.ts` — `getRandomFact()`: `GET /api/v2/facts/random?language=en` → `ok {text}` | `unavailable`.

- `message-log-client.ts` — `messageLogClient`: `save(message)` → `ok | failed`; `getMessages({chatId?, offset, limit})` →
  `ok {messages, total} | unavailable`; `getDialogs({limit})` → `ok {dialogs} | unavailable`; `photoText(url)` — вид фото в журнале.

### Корень
- `deno.json` — задачи `dev:*`, `check`, `db:push`, `deploy` (у каждой `description`).
- `scripts/dev.ts` — локальная разработка (см. ниже); `scripts/check-layers.ts` — правило зависимостей.
- `supabase/migrations/` — схема базы, `docs/er-diagram.puml` — она же на диаграмме.
- `supabase/config.toml` — локальный стек и все функции из `supabase/functions` с `verify_jwt = false`.

## База данных
- **Схема меняется только новой миграцией:** `supabase migration new <осмысленное_имя>`, SQL — в `supabase/migrations`.
  Применённую миграцию не править: изменения — следующей, с `ALTER TABLE`. В Studio и руками в базе ничего не менять.
- **Доступ к базе — только через адаптеры** (`supabase-js`, `createClient<Database>`), всегда проверять `error`.
- **Бизнес-логики в базе нет:** никаких триггеров и SQL-функций. В базе — ограничения (`CHECK`, `UNIQUE`), индексы
  и представления для чтения. Что и когда сохранять, решает application.
- Новая таблица или представление: RLS включить (у представления — `security_invoker`), права — только `service_role`.
- **Порядок после новой миграции:**
  1. применить локально: `supabase migration up --local` или с нуля `deno task dev:reset` (локальные данные удалятся);
  2. перегенерировать типы: `deno task dev:types`;
  3. `deno task check`;
  4. обновить `docs/er-diagram.puml`;
  5. применить в облаке: `deno task db:push` (`supabase db push --remote`; без флага CLI 3 работает с локальной базой), и только потом `deno task deploy`, если код зависит от новой схемы.

## Конфигурация и секреты
- `Deno.env` читает только `supabase/src/config.ts`; остальной код импортирует `config` (`application` и
  `health` — нет).
- Обязательные `TELEGRAM_TOKEN`, `WEBHOOK_SECRET`: без них функция падает на старте с ошибкой
  `Missing config value: <ключи>`. `PUBLIC_URL` нужен только `set-webhook`.
- `SUPABASE_URL` и `SUPABASE_SERVICE_ROLE_KEY` Supabase передаёт функциям сама, локально и в облаке: ни в `.env`, ни
  в секреты их не записывать. Ключ `service_role` в админку и в репозиторий не попадает.
- В облаке значения — секреты Supabase (`supabase secrets set`), после их смены функции деплоятся заново.
- Локально — `.env` (токен и секрет **dev-бота**, пишется руками по `.env.example`) и `.env.local`
  (`PUBLIC_URL` туннеля, пишет `scripts/dev.ts`). Скрипт склеивает их в `supabase/.temp/dev/functions.env`
  для `supabase functions serve --env-file`. `.env*` в `.gitignore`, в git лежит только `.env.example`.
- Новая переменная = ключ в `config` + строка в `.env.example`.

## Запуск и деплой
- Нужны Docker, Deno 2, Supabase CLI, cloudflared.
- **Локально** (`docs/c4/c4-deployment-local.puml`): отдельный dev-бот со своим токеном — webhook основного бота
  локально не трогаем. `deno task dev:start`: `dev:stack:start` (только Postgres, PostgREST и API Gateway, остальные
  контейнеры исключены через `supabase start -x`, лишние сервисы выключены в `config.toml`; затем
  применяются новые миграции) → туннель
  cloudflared к `127.0.0.1:54321` в фоне → `supabase functions serve` с hot reload → ожидание, пока адрес
  туннеля появится в публичном DNS и `health` ответит через туннель → `set-webhook`, только если адрес
  изменился (последний зарегистрированный хранится в `supabase/.temp/dev/webhook-url`). Ctrl+C останавливает
  функции, `deno task dev:stop` — туннель и стек.
- **Production** (`docs/c4/c4-deployment-production.puml`): облачный проект Supabase. `supabase link`,
  `supabase secrets set ...`, включённый Data API со схемой `public` (без него `supabase-js` не видит базу), `deno task db:push`, `deno task deploy`, затем один вызов `set-webhook`. Админка — Render
  Static Site из репозитория `admin_front`. Проверка —
  `https://<project-id>.supabase.co/functions/v1/health`.

## Как работать с этими правилами
- Перед изменением кода определить слой каждой новой обязанности: «как пришёл HTTP-запрос» — Edge-функция (общее для API админки — `admin-http.ts`),
  «как разобрать команду» — presentation, «что делаем с данными» — application, «как говорим с внешним API» —
  adapters, «как это читается» — presenter.
- Существующий код — не образец, если он нарушает правило: сначала сказать о нарушении и исправить.
- Документация описывает правила, а не подстраивается под код. Код и правила расходятся — исправляется код
  (или правило меняется явно, с согласия пользователя).
- Сменился внешний сервис — сначала обновить его спецификацию в `docs/specs/` и все упоминания в соседних, потом код.
- Диаграммы и таблица ручной проверки обновляются в той же задаче: изменился состав компонентов или функций,
  сигнатура `execute`, статус результата или текст ответа — обновить `docs/c4/`, `docs/use-cases/` и `README.md`;
  изменился API админки — `docs/api/admin-api.md`, изменилась схема — `docs/er-diagram.puml`.
- Диаграммы хранятся только как `.puml`. Посмотреть картинку:
  `plantuml -charset UTF-8 -tsvg docs/c4/*.puml docs/c4/edge-functions/*.puml docs/use-cases/*/*.puml docs/er-diagram.puml`
  (результат не коммитим).

## Planned evolution
Текущая схема — промежуточная. Следующие шаги (в этом порядке):
1. **Убрать исключение `application → presentation`.** Use case возвращает результат `{status, ...}`
   и ничего не отправляет; роутер команд (presentation) вызывает use case, отдаёт результат presenter'у
   и сам отправляет строку. Тогда presenter'ы зависят только от формы результата, а `application` не знает
   ни о текстах, ни о Telegram.
2. **Адаптеры — параметром.** Use case перестаёт импортировать адаптеры и получает их вторым аргументом
   `execute(input, {currencyRates, weatherReports, jokes, dogImages, facts})`; набор собирает presentation.
   Это позволит подменять внешние сервисы в тестах.
3. **Абстракция мессенджера.** Вместо прямого `telegramApiClient` в `replySender` — `messenger.sendMessage/sendPhoto`,
   чтобы те же сценарии работали в другом канале (например, Instagram).
4. **Автотесты** на use case'ы (с подменёнными адаптерами) и presenter'ы; таблица ручной проверки остаётся
   для проверки в продакшене.
