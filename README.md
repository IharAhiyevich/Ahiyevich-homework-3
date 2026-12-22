# home_bot

Telegram-бот на Supabase Edge Functions (Deno, TypeScript). Команды:

| Команда | Что делает | Внешний сервис |
|---|---|---|
| `/start` | приветствие с примерами команд | — |
| `/convert <сумма> <из валюты> <в валюту>` | конвертация валют | [Frankfurter](https://frankfurter.dev) |
| `/weather <город>` | текущая погода в городе | [Open-Meteo](https://open-meteo.com) |
| `/joke [категория]` | случайная шутка, с категорией — из неё | [JokeAPI](https://v2.jokeapi.dev) |
| `/dog [порода]` | фото собаки (картинкой, не ссылкой), с породой — этой породы; порода в подписи | [Dog CEO](https://dog.ceo/dog-api/) |
| `/fact` | случайный факт на английском (задание со звёздочкой) | [Useless Facts](https://uselessfacts.jsph.pl) |

На любое другое сообщение бот отвечает списком команд.

Бот сохраняет текстовую переписку в базу (Supabase Postgres). Её показывает админка — отдельный репозиторий
[admin_front](https://github.com/IharAhiyevich/admin_front); API для неё — функции `get-dialogs` и `get-messages`,
контракт — [docs/api/admin-api.md](docs/api/admin-api.md). Входа в админку пока нет: переписку видит любой, кто знает адрес.

## Документация

- Правила архитектуры, слои, решения дизайн-ревью, платформа: [AGENTS.md](AGENTS.md).
- Спецификации: [docs/specs/01-currency-exchange.md](docs/specs/01-currency-exchange.md) (`/start`, `/convert`,
  ответ по умолчанию), [docs/specs/02-weather.md](docs/specs/02-weather.md) (погода, источник — Open-Meteo),
  [docs/specs/03-joke.md](docs/specs/03-joke.md), [docs/specs/04-dog.md](docs/specs/04-dog.md),
  [docs/specs/05-message-log.md](docs/specs/05-message-log.md) (журнал переписки),
  [docs/specs/06-admin-chat-history.md](docs/specs/06-admin-chat-history.md) (админка),
  [docs/specs/07-fact.md](docs/specs/07-fact.md) (задание со звёздочкой),
  [docs/specs/08-dog-breed.md](docs/specs/08-dog-breed.md) (своя доработка: `/dog <порода>` и подпись).
- Use case диаграммы (успех и отказы): [docs/use-cases/user](docs/use-cases/user), [docs/use-cases/admin](docs/use-cases/admin).
- Схема базы: [docs/er-diagram.puml](docs/er-diagram.puml), источник — [supabase/migrations](supabase/migrations).
- C4: [контекст](docs/c4/c4-1-context.puml), [контейнеры](docs/c4/c4-2-container.puml) (каждая Edge-функция —
  отдельный контейнер), компоненты — [docs/c4/edge-functions](docs/c4/edge-functions),
  развёртывание — [локально](docs/c4/c4-deployment-local.puml) и [production](docs/c4/c4-deployment-production.puml).
  Картинки: `plantuml -charset UTF-8 -tsvg docs/c4/*.puml docs/c4/edge-functions/*.puml docs/use-cases/*/*.puml docs/er-diagram.puml`
  (SVG в репозиторий не кладём).

## Структура

```text
deno.json                задачи deno task (dev:*, check, db:push, deploy)
scripts/dev.ts           локальная разработка: стек, туннель, функции, webhook
scripts/check-layers.ts  проверка правила зависимостей между слоями
supabase/
  config.toml            локальный стек и функции (verify_jwt = false)
  migrations/            схема базы: таблица messages, представление dialogs
  functions/
    database.types.ts    типы базы (deno task dev:types)
    telegram-webhook/    принимает update от Telegram, проверяет секретный заголовок
    set-webhook/         регистрирует webhook на PUBLIC_URL
    get-dialogs/         API админки: список диалогов
    get-messages/        API админки: страница сообщений
    health/              200 {"status":"ok"}
  src/
    config.ts            все переменные окружения
    presentation/        разбор команд (telegram-message-router), presenter'ы (тексты, JSON), CORS
    application/         use case'ы: команды, журнал, запросы админки
    adapters/            клиенты Telegram, Frankfurter, Open-Meteo, JokeAPI, Dog CEO, Useless Facts и базы
```

## Локальная разработка

Нужны Docker Desktop (запущен), [Deno 2](https://deno.com), [Supabase CLI](https://supabase.com/docs/guides/cli)
и [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/).

1. Создать в @BotFather **отдельного dev-бота**. Токен основного бота локально не используется:
   `dev:start` переводит webhook бота из `.env` на туннель.
2. Скопировать `.env.example` в `.env`, вписать `TELEGRAM_TOKEN` dev-бота и любой `WEBHOOK_SECRET`.
3. `deno task dev:start` — одна команда: минимальный стек Supabase в Docker, миграции, туннель Cloudflare,
   функции с hot reload и регистрация webhook (только если адрес туннеля изменился). Написать dev-боту.
4. Ctrl+C останавливает функции; стек и туннель продолжают работать. Всё остановить: `deno task dev:stop`.
5. Админка: `npm run dev` в репозитории `admin_front`, адрес API — `http://127.0.0.1:54321/functions/v1`.
   Для неё одной хватит `deno task dev:stack:start` и `deno task dev:functions`.

База создаётся миграциями с нуля: `deno task dev:reset` удаляет локальные данные и применяет их заново.

| Задача | Что делает |
|---|---|
| `deno task dev:start` | стек + туннель + функции + webhook |
| `deno task dev:stop` | останавливает туннель и стек |
| `deno task dev:stack:start` / `dev:stack:stop` | только стек (Postgres, PostgREST и API Gateway, остальное исключено) и новые миграции |
| `deno task dev:reset` | пересоздаёт локальную базу по миграциям, данные удаляются |
| `deno task dev:types` | обновляет `database.types.ts` по локальной базе (после новой миграции) |
| `deno task dev:tunnel` | туннель в фоне, адрес — в `PUBLIC_URL` в `.env.local` |
| `deno task dev:functions` | `supabase functions serve` с hot reload и переменными из `.env` + `.env.local` |
| `deno task dev:webhook` | регистрирует webhook dev-бота (функции должны быть запущены) |
| `deno task check` | проверка типов и правила зависимостей между слоями |
| `deno task db:push` | применяет новые миграции к базе связанного проекта |
| `deno task deploy` | деплой всех функций в связанный проект Supabase |

Свежий адрес быстрого туннеля Telegram видит не сразу. Поэтому `dev:start` ждёт, пока адрес появится в публичном
DNS и `health` ответит через туннель, и только потом регистрирует webhook. Если Cloudflare отвечает `429`,
подождать минуту и запустить снова.

## Деплой в Supabase

```bash
supabase link --project-ref <project-id>
supabase secrets set TELEGRAM_TOKEN=<основной бот> WEBHOOK_SECRET=<строка> PUBLIC_URL=https://<project-id>.supabase.co
deno task db:push
deno task deploy
curl https://<project-id>.supabase.co/functions/v1/set-webhook
```

В проекте должен быть включён **Data API** со схемой `public` (Dashboard → Data API): через него `supabase-js` работает
с базой. Иначе бот отвечает, но ничего не сохраняет, а API админки возвращает `503` (в логах — `PGRST002`).
Таблицы при этом закрыты: права есть только у `service_role`.

`deno task db:push` — это `supabase db push --remote`: без флага CLI 3 применяет миграции к локальной базе.

`verify_jwt = false` для всех функций записан в `supabase/config.toml`, флаг в команде не нужен.
После смены секретов функции нужно задеплоить заново. Логи: Dashboard → Edge Functions → Logs.

## Ручная проверка

Автотестов пока нет. Сценарии проходятся в чате с ботом (локально — с dev-ботом); в группе к команде можно дописать `@имя_бота`.

| Сообщение | Ожидаемый ответ |
|---|---|
| `/start` | `👋 Привет, <имя>! Я умею конвертировать валюты, показывать погоду, шутить, присылать фото собак и интересные факты.`, `Попробуй, например:` и строки `/convert 100 USD EUR`, `/weather Минск`, `/joke programming`, `/dog`, `/fact` |
| `привет` | `Рад буду помочь, выбери команду:` и список: `/start - приветствие`, `/convert …`, `/weather …`, `/joke [категория] - шутка, например /joke programming`, `/dog [порода] - фото собаки, например /dog husky`, `/fact - случайный факт` |
| `/foo` | Тот же список команд, что на `привет` |
| Стикер или фото | Тот же список команд, что на `привет` |
| `/convert 100 usd eur` | `💱 100 USD = <сумма> EUR` и `Курс на <дата>: 1 USD = <курс> EUR` |
| `/convert 12,5 EUR RUB` | `💱 12.5 EUR = <сумма> RUB` и строка с курсом |
| `/convert abc USD EUR` | `🤔 Не понял запрос.` и подсказка `Формат: /convert <сумма> <из валюты> <в валюту>` / `Например: /convert 100 USD EUR` |
| `/convert` | `🤔 Не понял запрос.` и та же подсказка формата |
| `/convert 100 USD XXX` | `❌ Не знаю такую валюту (XXX).` и подсказка формата |
| `/weather Минск` | `🌤 Минск, Беларусь (<местное время>)`, `<описание>, <t>°C (ощущается как <t>°C)`, `Ветер <v> км/ч, влажность <h>%` |
| `/weather New York` | Погода в Нью-Йорке (город из двух слов распознан целиком) |
| `/weather` | `🤔 Не указан город.` и подсказка `Формат: /weather <город>` / `Например: /weather Минск` |
| `/weather Nowhereville` | `❌ Не нашёл город «Nowhereville».` и подсказка формата |
| `/joke` | `😄 <шутка>` из любой категории, на английском |
| `/joke programming` | `😄 <шутка>` из категории Programming |
| `/Joke PROGRAMMING` | `😄 <шутка>` из категории Programming (регистр не важен) |
| `/joke` несколько раз | Встречаются оба вида: одна часть — `😄 <текст>`; две части — `😄 <завязка>`, пустая строка, `<развязка>` |
| `/joke foo` | `❌ Не нашёл шуток в категории «foo».`, подсказка `Формат: /joke или /joke <категория>` / `Например: /joke programming` и `Категории: Any, Misc, Programming, Pun, Spooky, Christmas` |
| `/joke dark` | `❌ Не нашёл шуток в категории «dark».`, подсказка формата и список категорий (в безопасном режиме шуток Dark нет) |
| `/joke programming please` | `🤔 Не понял запрос.` и подсказка формата |
| `/dog` | Фото случайной собаки картинкой (не ссылкой), подпись `🐶 <порода>` |
| `/dog` два раза подряд | Два фото, обычно разные |
| `/dog husky` | Фото хаски, подпись `🐶 husky` |
| `/Dog HUSKY` | Фото хаски (регистр не важен) |
| `/dog hound afghan` | Фото афганской борзой, подпись `🐶 hound afghan` |
| `/dog hound` | Фото гончей любой подпороды, подпись `🐶 hound <подпорода>` |
| `/dog foo` | `❌ Не нашёл породу «foo».` и подсказка `Формат: /dog или /dog <порода>` / `Например: /dog husky или /dog hound afghan` / `Породы: https://dog.ceo/dog-api/breeds-list` |
| `/dog пожалуйста` | `❌ Не нашёл породу «пожалуйста».` и подсказка формата |
| `/dog hound afghan please` | `🤔 Не понял запрос.` и подсказка формата |
| `/fact` | `🤓 <факт на английском>` |
| `/fact` два раза подряд | Два факта, обычно разные |
| `/Fact пожалуйста` | `🤓 <факт>`, лишнее слово игнорируется |

### Отказы внешних сервисов

Сервис «ломается» неверным адресом в настройках: строка в `.env` (локально, затем перезапуск `deno task dev:start`)
или секрет в Supabase (`supabase secrets set ...`, затем `deno task deploy`). После проверки убрать и перезапустить.

| Настройка и сообщение | Ожидаемый ответ |
|---|---|
| `JOKE_API_BASE_URL="https://no-such-host.invalid"`, затем `/joke` | `⚠️ Сервис шуток сейчас недоступен, попробуй позже.` |
| То же, затем `/joke programming` | `⚠️ Сервис шуток сейчас недоступен, попробуй позже.` |
| То же, затем `/start` | Обычное приветствие: остальные команды работают |
| `DOG_API_BASE_URL="https://dog.ceo/api/broken"` (Dog CEO отвечает 404), затем `/dog` | `⚠️ Сервис с фото собак сейчас недоступен, попробуй позже.` |
| То же, затем `/joke` | Обычная шутка: остальные команды работают |
| `FACT_API_BASE_URL="https://uselessfacts.jsph.pl/api/v2/broken"` (сервис отвечает 404), затем `/fact` | `⚠️ Сервис фактов сейчас недоступен, попробуй позже.` |
| То же, затем `/dog` | Фото собаки с подписью: остальные команды работают |
| `FRANKFURTER_API_BASE_URL="https://no-such-host.invalid"`, затем `/convert 10 usd eur` | `⚠️ Сервис курсов сейчас недоступен, попробуй позже.` |
| `FORECAST_API_BASE_URL="https://no-such-host.invalid"`, затем `/weather Минск` | `⚠️ Сервис погоды сейчас недоступен, попробуй позже.` |
| Telegram не смог отправить фото (см. ниже), затем `/dog` | `⚠️ Не получилось отправить фото, попробуй ещё раз.` |

Как проверить отказ Telegram (локально): поднять «Dog CEO», который отдаёт адрес страницы вместо картинки,
и указать его в `.env`.

```bash
mkdir -p /tmp/fake-dog/breeds/image && printf '{"status":"success","message":"https://example.com/"}' > /tmp/fake-dog/breeds/image/random && python3 -m http.server 8099 -d /tmp/fake-dog
```

В `.env`: `DOG_API_BASE_URL=http://host.docker.internal:8099` (функции работают в Docker, `localhost` там — сам контейнер). Telegram не принимает HTML-страницу как фото
и отвечает `ok: false`.

### Журнал переписки

Смотреть в админке или в базе: `docker exec supabase_db_home-bot psql -U postgres -c "select chat_id, role, text, sent_at from messages order by id"`.

| Действие | Ожидаемый результат |
|---|---|
| `/start` | Два сообщения: `/start` (`user`) и приветствие (`assistant`) |
| `/dog` | `/dog` (`user`) и `[фото] <адрес картинки>` (`assistant`) |
| Любое сообщение от пользователя без username и фамилии | Сообщение есть, имя сохранено, остальное пусто |
| Стикер, фото, изменение отправленного сообщения | В журнале ничего не появилось; на стикер и фото бот ответил списком команд |
| Один и тот же update отправлен на webhook дважды | Сообщение пользователя одно |
| База не работает (локально: `docker stop supabase_rest_home-bot`), затем `/weather Минск` | Бот отвечает погодой, в логе функции — `Message log save failed`. Вернуть: `docker start supabase_rest_home-bot` |

### API админки

| Запрос | Ожидаемый ответ |
|---|---|
| `curl "<base>/get-dialogs"` | `200`, диалоги, сверху самый свежий |
| `curl "<base>/get-messages"` | `200`, не больше 5 сообщений всех диалогов от новых к старым, `total`, `totalPages` |
| `curl "<base>/get-messages?chatId=<id>&page=2"` | `200`, вторая страница одного диалога |
| `curl "<base>/get-messages?page=9999"` | `200`, `messages: []`, `total` настоящий |
| `curl "<base>/get-messages?page=0"`, `?page=abc`, `?chatId=abc` | `400`, `invalid-page` или `invalid-chat-id` |
| `curl -X POST "<base>/get-messages"` | `405`, `method-not-allowed` |
| `curl -i -X OPTIONS "<base>/get-messages"` | Успех (2xx) и заголовки `Access-Control-Allow-*`; локально на `OPTIONS` отвечает сам API Gateway (`200`) |
| База не работает, `curl -i "<base>/get-dialogs"` | `503`, `unavailable`, заголовки CORS на месте |

### Webhook и health

`<base>` — `https://<project-id>.supabase.co/functions/v1` в облаке или `http://127.0.0.1:54321/functions/v1` локально.

| Запрос | Ожидаемый ответ |
|---|---|
| `curl <base>/health` | `200`, `{"status":"ok"}` |
| `curl -X POST <base>/telegram-webhook -d '{}'` (без секретного заголовка) | `401`, `{"message":"Unauthorized"}` |
| `curl <base>/telegram-webhook` (GET) | `405`, `{"message":"Method Not Allowed"}` |
| `curl <base>/set-webhook` | `200`, `{"ok":true,"webhookUrl":"<PUBLIC_URL>/functions/v1/telegram-webhook",...}`; повторный вызов — то же самое. `POST` работает так же |
| `curl -X DELETE <base>/set-webhook` (любой метод, кроме GET и POST) | `405`, `{"message":"Method Not Allowed"}`; webhook не меняется |
