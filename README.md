# Harzha

Мобильная витрина для магазина одежды, с корзиной и черновиком заказа в мессенджер.

## Структура репозитория

Один Git-репозиторий, два самостоятельных приложения:

```text
harzha/
├── frontend/     # Next.js / React / TypeScript (package.json)
├── backend/      # Go / PostgreSQL (go.mod)
├── docs/         # Документация
├── infra/        # Инфраструктура
├── scripts/      # Запуск и обслуживание
├── .agents/      # Skills
├── .codex/       # Агенты
├── AGENTS.md     # Правила проекта
└── compose.yaml  # PostgreSQL
```

У приложений независимые зависимости и проверки: frontend — `npm run check`, backend — `./scripts/go-local.sh test ./...` из корня. Сборка на VPS выполняет проверки обоих приложений.

## Первый этап

Разработан локальный прототип каталога на Next.js и React с Feature-Sliced Design. Данные демонстрационные, для четырёх товаров используются сгенерированные фотографии из frontend/public/demo/. Витрина включает обложку магазина, профиль, быстрые категории, закреплённые фильтры, поиск, варианты, корзину и подготовку текста заказа. Настоящие контакты продавца, отправка через мессенджеры, кабинет и PostgreSQL API будут подключены поэтапно.

## Запуск frontend

Потребуется Node.js 22.18+ и npm. На текущем Mac использованы Node.js 22.22.2, Next.js 16.5.3 и React 19.3.1. Зависимости установлены, package-lock.json создан.

```bash
cd frontend
npm install
npm run dev
```

Открыть http://localhost:3000/demo. Если в ограниченной среде Turbopack не может запустить наблюдение за файлами, проверен альтернативный dev-режим: `WATCHPACK_POLLING=true npm run dev -- --webpack`. Также проверен запуск собранной версии: `npm run build && npm run start -- --hostname 127.0.0.1 --port 3000`. Проверки: `npm run check:fsd`, `npm test`, после установки зависимостей — `npm run typecheck` и `npm run build`.

## Запуск Go API

Нужны Go 1.26+ (есть локальная версия в .tools/go) и запущенный Docker Desktop.
Из корня harzha выполните:

```bash
./scripts/start-api.sh
```

Скрипт запускает PostgreSQL 17 через Compose, ждёт готовности и запускает API. Если задана DATABASE_URL, подключается к указанной базе без Docker. Используйте отдельную базу Harzha: при старте автоматически применяются новые SQL-файлы из backend/internal/database/migrations. Уже применённые миграции не меняйте. Для локальной разработки API слушает 127.0.0.1:8080.

- /api/v1/health — процесс API.
- /api/v1/ready — соединение с базой (200 или 503). Доступно также через localhost:3000.
- ./scripts/go-local.sh test ./... — тесты. Для интеграционного теста задайте TEST_DATABASE_URL отдельной тестовой базы с правом CREATE SCHEMA.

Ник Instagram хранится в shops.slug. Он определяет логин, название и адрес. Регистрация, вход, выход и сессии обслуживаются Go через `/api/v1/auth/{register,login,logout,me}`. Next.js обращается к API с сервера по API_BASE_URL. Для HTTPS выставьте COOKIE_SECURE=true на Go. Каталог и фотографии пока хранятся в SQLite. Таблица seller_links связывает имя магазина с UUID владельца из Go. Старые cookie SQLite не действуют.

### Локальная разработка без Docker

В корне репозитория один раз выполните `npm ci --prefix scripts/pg-local`. Затем запустите в разных терминалах из корня:

```bash
node scripts/pg-local/server.mjs
```

```bash
export DATABASE_URL="$(cat .local/pg-lite/connection)"
./scripts/start-api.sh
```

База PGlite сохраняется в `.local/pg-lite/data`. Сервер рассчитан на одно локальное подключение и только на разработку. После его перезапуска заново прочитайте connection и перезапустите API. Не запускайте две базы на одном каталоге. При переходе на PostgreSQL перенесите данные с сохранением UUID владельцев. Простая подмена базы приведёт к потере доступа к прежним каталогам.

### Однократный импорт старых магазинов

До открытия регистрации остановите API и запись в каталог. Сделайте резервную копию SQLite и задайте DATABASE_URL для нужной базы. В корне выполните `node scripts/import-sellers.mjs`, затем запустите API. По умолчанию источник — frontend/.data/sellers.sqlite. Для альтернативного файла укажите абсолютный HARZHA_SQLITE_PATH. Импорт переносит только прежние scrypt-хеши, сохраняет исходные данные и проверяет совпадение владельцев при повторном запуске. Конфликт имени с другим хешем прерывает импорт. В случае сбоя после фиксации PostgreSQL повторите команду для завершения привязки. Для новых аккаунтов Go нужен отдельный бэкап базы Go.

## FSD

Корневой frontend/app — только роутинг Next.js. Архитектурные слои в frontend/src: _app, _pages, widgets, features, entities, shared. Префиксы подчеркивания сохраняют раздельность FSD и Next.js. Между слоями импорт через публичный API среза (index.ts). Импорты идут к нижележащим слоям. UI в ui, типы и правила в model, взаимодействие с данными в api.

Документация: docs/Harzha-MVP.md.

Перед деплоем обновить версии зависимостей до актуальных поддерживаемых релизов и проверить security advisories. Для локальных проверок используется отдельная база.

## Развёртывание на harzha.ru

На VPS рабочий каталог — `/opt/harzha`. Используйте `compose.prod.yaml` из этого каталога. Caddy принимает HTTP и HTTPS, Go и Next.js доступны внутри сети Compose. Сертификаты Caddy и PostgreSQL хранятся в именованных томах. Каталог и фото находятся в `data/sellers.sqlite` на диске VPS, каталог data должен быть доступен для записи UID 1000. В серверном файле `.env` с правами 0600 хранится POSTGRES_PASSWORD (64 случайных шестнадцатеричных символа). Смена значения в файле требует синхронной смены пароля в самой БД.

### Публикация из GitHub

Из корня проекта на Mac отправьте проверенные изменения в [main](https://github.com/malhbale/harzha/tree/main). Если работаете в отдельной ветке, объедините её с main через Pull Request.

```sh
git status --short
git add frontend backend
git diff --cached --stat
git commit -m "Описание изменений"
git push origin main
```

На VPS таймер harzha-deploy.timer проверяет main раз в минуту. Ключ сервера имеет доступ на чтение проекта. Скрипт infra/deploy.sh собирает Docker-образы из конкретного коммита, выполняет тесты, создаёт бэкап и обновляет api и frontend. Сборка выполняется последовательно с учётом 3 ГБ RAM. При переключении возможен краткий перерыв. После запуска проверяются health, ready, /demo и /login. При сбое запуска скрипт возвращает предыдущие образы. Миграции должны быть совместимы с предыдущей версией API, откат образов сохраняет текущую схему базы.

Команды на VPS для проверки статуса и повторного запуска после исправления внешней ошибки:

```sh
cd /opt/harzha
cat releases/live
sudo journalctl -u harzha-deploy.service -n 50 --no-pager
sudo docker compose -f compose.prod.yaml ps
```

При ошибке сборки или запуска таймер пропускает проблемный коммит до следующего push. Для повторной попытки того же коммита после устранения причины выполните `rm -f /opt/harzha/releases/failed`. Для отмены изменения кода опубликуйте `git revert` в main.

Файл compose.prod.yaml, настройки Caddy, systemd и бэкапов обновляются вручную по SSH. На сервере скрипт деплоя установлен в /usr/local/bin/harzha-deploy. Сборка берёт исходники через git archive из releases/repo.git. Для ручного обновления приложения используйте `sudo systemctl start harzha-deploy.service`.

После изменения Caddyfile выполните `sudo docker compose -f compose.prod.yaml exec -T caddy caddy reload --config /etc/caddy/Caddyfile`. Go применяет SQL-миграции при старте. Перед первым запуском на новом сервере восстановите обе базы из одного комплекта и проверьте соответствие seller_links.owner_id и shops.owner_id.

Таймер `harzha-backup.timer` запускает `infra/backup.sh` в 02:00 UTC. В `/opt/harzha/backups/<UTC>/` сохраняются дамп PostgreSQL db.dump и SQLite sellers.sqlite. Срок хранения — семь дней на том же VPS. Проверка последнего запуска — `sudo systemctl status harzha-backup.service`. Для восстановления остановите запись, сделайте текущую копию, восстановите db.dump через pg_restore в пустую БД и проверьте sellers.sqlite через PRAGMA integrity_check. Перед включением сайта сверьте UUID и права на каталог с фото.
