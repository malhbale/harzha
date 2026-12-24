---
name: harzha-frontend
description: Разработка и изменение frontend Harzha на Next.js, React и TypeScript по FSD, включая витрину, кабинет продавца и интеграцию с API. Use for Harzha frontend features and UI implementation.
---

# Frontend Harzha

- Корень Next.js — `frontend/`, маршруты — `frontend/app/`, компоненты и логика — `frontend/src/`. Перед изменением маршрутов и серверных API ознакомься с `frontend/AGENTS.md` и соответствующим руководством установленной версии Next.js в `frontend/node_modules/next/dist/docs/`.
- Соблюдай границы FSD: `_app → _pages → widgets → features → entities → shared`. Между срезами импортируй их публичный API (`index.ts`). Соседние срезы одного слоя не связывай напрямую. Для общего контракта используй уже существующие типы в `shared/model`.
- Основные точки входа: `frontend/src/_pages/seller/`, `frontend/src/_pages/storefront/`, `frontend/src/widgets/storefront/`. Корневой `app/` оставляй тонким слоем маршрутизации.
- Для интеграции с Go используй относительные URL `/api/v1/...`; проксирование настроено в `frontend/next.config.ts`. Не смешивай серверные методы и данные с клиентскими компонентами.
- Авторизация работает через Go. Каталог хранится в SQLite и привязан к ownerId из Go. При переносе на Go сохрани пользовательские сценарии; не оставляй два конкурирующих источника данных активными для одного сценария.
- Не возвращай удалённые 3D-модели без запроса пользователя. Сохраняй простоту регистрации: ник магазина в Instagram и пароль Harzha.
- После функционального изменения выполни в `frontend/` `npm run check`. Для изменения интерфейса проверь соответствующий маршрут и его мобильный вид.
