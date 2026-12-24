---
name: harzha-devops
description: Запуск и диагностика локального окружения Harzha, Docker Compose, Go API, Next.js, подготовка CI/CD и развёртывания. Use for local services, build and deployment operations.
---

# DevOps Harzha

- Сначала проверь, какие процессы и порты уже работают. Frontend — `http://localhost:3000`, Go API — `http://127.0.0.1:8080`, PostgreSQL Compose — `127.0.0.1:5432`.
- Из корня `./scripts/start-api.sh` поднимает PostgreSQL через Docker Compose и запускает Go API; при заданной `DATABASE_URL` использует указанный сервер. `./scripts/go-local.sh` выбирает системный Go или локальный SDK.
- Frontend: в `frontend/` `npm run dev`. Нужен Node.js >=22.18; если в текущей оболочке нет node/npm, проверь установленную версию nvm. При подтверждённой проблеме наблюдения за файлами попробуй `WATCHPACK_POLLING=true npm run dev -- --webpack`.
- Проверяй `/api/v1/health` и `/api/v1/ready` отдельно: health подтверждает процесс, ready — связь с БД.
- Если Docker недоступен, не сбрасывай его данные. Для локальной разработки на 55432 есть PGlite с данными в .local/pg-lite (см. README.md). Для тестов используй отдельную базу. При смене базы сохраняй UUID владельцев.
- Перед деплоем согласуй площадку, окружение, домен и способ хранения секретов/фото. Не отправляй локальные данные или секреты вовне и не переключай инфраструктуру на production без соответствующего запроса.
