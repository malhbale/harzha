# Источники для ролей и навыков Harzha

Аудит от 24 декабря 2026 года. Локальные ориентиры — Next.js 16.5.3, React 19.3.1, Go 1.26.0, pgx 5.13.0 и PostgreSQL 17 из Compose. Проектные правила и фактический код задают границы применения источников. Роли и навыки Harzha описаны своими словами. Сторонние навыки, профили, скрипты, плагины и архивы для этого аудита не устанавливались. Проверка отдельной зависимости AI Memory описана в [документации памяти](ai-memory.md).

Материалы о неоморфизме ниже относятся к ранней версии. Действующие правила внешнего вида и проверки интерфейсов приведены в [дизайн-системе Harzha](design-system.md).

## Проверенные материалы и решения

| Источник и версия | Авторство и лицензия | Решение |
| --- | --- | --- |
| [WCAG 2.2, Recommendation 12.12.2024](https://www.w3.org/TR/2024/REC-WCAG22-20241212/) | W3C, W3C Document License | Сверены критерии 1.4.1, 1.4.3, 1.4.4, 1.4.10, 1.4.11, 2.1.1, 2.4.7, 2.4.11 и 2.5.8. В Harzha проверяются контраст текста и признаков управления, различимость состояний, клавиатура и видимый фокус. Числа и исключения берутся из критериев. Учёт `prefers-reduced-motion` также задан требованиями Harzha. |
| [Vercel Web Design Guidelines v1.1.0](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/web-design-guidelines/SKILL.md) и [Web Interface Guidelines, снимок правил](https://github.com/vercel-labs/web-interface-guidelines/blob/434b7f91364665f2f733b310ec54809bf8f37937/command.md) | Vercel Labs. MIT в исходном репозитории правил. Отдельная лицензия в заголовке этого навыка и корне набора не найдена | Сверены подписи элементов, видимый фокус и проверка разных размеров экрана. В v1.1.0 вложенный файл читается локально. Его SHA-256 совпал с закреплённым upstream и суммой в навыке. Архив навыка и инструкция его пересборки исключены. Отдельный upstream-установщик загружает содержимое меняющейся ветки и пишет в пользовательские конфигурации, поэтому он исключён. |
| [Vercel React Best Practices v1.0.0](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-best-practices/SKILL.md) | Vercel Engineering, MIT заявлена в заголовке навыка | Проверен входной файл. Набор отдельных правил, генераторы и скомпилированный `AGENTS.md` здесь не приняты. Общие практики React сверены с документацией React. Настройки кэширования и загрузки сверяются с установленным Next.js. |
| [Next.js AI Agents](https://nextjs.org/docs/app/guides/ai-agents), установленные главы Next.js 16.5.3 | Vercel, MIT в установленном пакете | Для App Router проверяются документация из `next/dist/docs`, граница server/client и поведение в работающем приложении. Автоустановка Next.js Skills и привязка инструментов из веб-примеров исключены. |
| [Rules of React](https://github.com/reactjs/react.dev/tree/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/rules) | React Team и участники, CC BY 4.0 для документации | Проверены чистота рендера, неизменяемость props и state, правила вызова Hooks. Веб-документация общая для React 19 и не выдается за снимок тега 19.3.1. Версия установленных React и React DOM сверяется по зависимостям Harzha. |
| [Feature-Sliced Design skill](https://github.com/feature-sliced/skills/tree/0707f9e409bffaec0a1e8ae7ed7e629b03b981c0/feature-sliced-design) | Сопровождающие Feature-Sliced Design. Лицензия на уровне репозитория и в заголовке навыка не подтверждена | Проверены входной файл и текстовые вложения. В Harzha действуют импорты вниз и публичные API срезов. Рекомендация навыка ограничивать использование `widgets` проектный слой не отменяет. Варианты обхода границ и примеры других фреймворков исключены. |
| [JetBrains Modern Go Guidelines](https://github.com/JetBrains/go-modern-guidelines/tree/155dc7ca10da5e1f6c841503086957b1b37f5815/plugin/skills/use-modern-go) | JetBrains, Apache-2.0 | Проверены навык, POSIX- и PowerShell-обёртки и их файл версии. При отсутствии CLI обёртки устанавливают его через `go install`, затем выполняют. Навык и CLI исключены. Версию языка определяют `go.mod` и локальный инструментарий проекта. |
| [Go net/http и testing, go1.26.0](https://github.com/golang/go/tree/d90b98e65320778f3b1f99a6951ab20f04d218b3/src) | The Go Authors, BSD-3-Clause | Сверены стандартный HTTP API и пакет для тестирования. Существующие маршруты и серверные границы Harzha сохранены. [net/http для Go 1.26.0](https://pkg.go.dev/net/http@go1.26.0) |
| [Samber Go Database v1.3.2](https://github.com/samber/cc-skills-golang/tree/545e9d9aaf00df6a5ac8ff6c7bb3f977a6621bbf/skills/golang-database) | Samber и участники, MIT | Сверены входной файл, четыре справочных вложения и тестовые примеры. Используются параметризованные запросы, явные границы транзакций и проверка ошибок. Рекомендация заменить локальный механизм миграций внешним инструментом и установка библиотек из примеров исключены. |
| [pgxpool v5.13.0](https://github.com/jackc/pgx/tree/1e38d71d74e94fd3b35cbe5b3415109a870d5b91/pgxpool) и [PostgreSQL 17](https://github.com/postgres/postgres/tree/c7419277b77958aebcc0e35effac643427010be1/doc/src/sgml) | Jack Christensen и участники, MIT. PostgreSQL Global Development Group, PostgreSQL License | Сверены поведение пула, транзакции, ограничения и изоляция. Применяются ручные версионируемые SQL-миграции и штатный pgx. Изоляция магазинов определяется проверенным серверным владельцем. [pgxpool v5.13.0](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.13.0/pgxpool), [изолированность транзакций PostgreSQL 17](https://www.postgresql.org/docs/17/transaction-iso.html) |
| [Bergside Neumorphism](https://github.com/bergside/awesome-design-skills/tree/f631a09b4fcc0166f2e2c1a8c81906ef680c57e8/skills/neumorphism) | Bergside, автор навыка typeui.sh, MIT | Проверены `SKILL.md`, `DESIGN.md` и HTML-маркеры генератора. В прежнем оформлении проверялись цвета, рельеф и состояния. Для текущей версии сохраняется проверка семантических цветов и состояний. Бирюзовая палитра, чужой бренд, desktop-first и моноширинные шрифты исключены. Цвет, тема и сценарии определяются [дизайн-системой Harzha](design-system.md). |
| [Playwright Best Practices](https://github.com/microsoft/playwright/blob/2f0ecd695e14ee0ea228030fe382326150d27805/docs/src/best-practices-js.md) | Microsoft и участники, Apache-2.0 | Проверены практики наблюдения за поведением пользователя, изоляции тестовых данных и проверок состояния интерфейса. Playwright не объявляется новой зависимостью Harzha. |
| [Google Engineering Practices, Code Review](https://github.com/google/eng-practices/tree/3bb3ec25b3b0199f4940b1aa75f0ac5c5753301c/review/reviewer) | Google и участники, CC BY 3.0 | Берём проверку корректности, дизайна, сложности и тестов, привязку замечаний к месту и краткое объяснение последствий. Независимость Reviewer, повторная проверка изменённого результата и право окончательного решения агента приёмки заданы процессом Harzha. |
| [Codex Configuration Reference](https://learn.chatgpt.com/docs/config-file/config-reference) и [Codex Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) | OpenAI, публичная документация. Отдельная лицензия на снимки страниц не подтверждена | Сверены проектные роли, явные модель и уровень, лимит дочерних агентов и наследование разрешений. Проверка документации и локального TOML сама по себе не подтверждает модель живой сессии. Параметры внешних провайдеров и команды передачи токена из справки неприменимы к Harzha. |
| [AWS Sample Codex Agent Team](https://github.com/aws-samples/sample-codex-agent-team/tree/280cc788c809c0424b50af25e24170ff62363e6b) | AWS Samples и участники, MIT-0 | Проверены инструкция, роли, конфигурация, связка hooks и установщик. Пример иллюстрирует раздельное владение файлами и этап ревью. Лимит потоков, модели, динамические пулы, автоматические hooks, плагины, запись в пользовательский профиль и внешние MCP исключены. |

## Просмотренные ориентиры и исключённые пакеты

Здесь проверялись опубликованные описания или отдельные входные файлы. Перечень контрольных сумм не распространяет проверку на весь пакет, его ссылки, вложенные профили или сборку.

| Источник | Наблюдение |
| --- | --- |
| [VoltAgent, awesome-codex-subagents](https://github.com/VoltAgent/awesome-codex-subagents/tree/89cb1ca1e22d3576f0e995d223c18d40126e2dbc) | VoltAgent и участники, MIT. Прочитаны README и текст лицензии. Коллекция профилей и их инструменты исключены, в том числе из-за рекомендуемых моделей вне матрицы Harzha. |
| [andongmin94, neumorphism-ui](https://github.com/andongmin94/neumorphism-ui/tree/1c8591df234984453ef8dc3db2b4a74b179c866a) | andongmin94, MIT с отдельными условиями для стороннего содержимого. Прочитаны README и текст лицензии. Внешний UI-реестр, шаблоны, зависимости и примеры установки исключены. |
| [FSD Layers](https://feature-sliced.design/docs/reference/layers) и [Public API](https://feature-sliced.design/docs/reference/public-api) | Сопровождающие Feature-Sliced Design, MIT в [репозитории документации](https://github.com/feature-sliced/documentation/blob/c944721bcf96857b04ba94856841b6c696d7ec91/LICENSE). Веб-страницы использованы для сопоставления терминов. Проектные правила и проверки импортов определяют допустимые границы. |
| [Understanding neumorphism in CSS](https://blog.logrocket.com/understanding-neumorphism-css/) | Fimber Elemuwa, LogRocket, 3 января 2023 года. Отдельная лицензия на переиспользование текста и примеров не подтверждена. Просмотрены разные направления теней и риски контраста как обзор. Код и встроенные демонстрации исключены. |
| [Видеореференс Soft UI](https://www.instagram.com/reel/DhVKW8yyxAR/) | Mohammad Ali согласно заданию. Веб-доступ к ролику не подтвердился, права на перенос материала не проверялись. Дизайн опирается на описание пользователя. Видеоряд, звук и содержание онбординга не использовались. |

## Состав и контрольные суммы

Ниже SHA-256 по исходным байтам выбранных файлов. Git-файлы получены по полному SHA из таблиц, Next.js — из установленного пакета 16.5.3. Для опубликованной рекомендации W3C и страниц OpenAI зафиксированы байты ответов на момент проверки. Суммы идентифицируют проверенный снимок и сами по себе ничего не говорят о безопасности содержимого.

### vercel-labs/agent-skills

```text
360b1240acfffa95e76373db9f837a1f28aba8f6d4c361e3d588be0eaefaa070  skills/web-design-guidelines/SKILL.md
d246b026f4f29b5823a9cc857f9edf3d2507002e055e32040cadeaf3b38e0234  skills/web-design-guidelines/references/command.md
0d00155e1626c715a89a7d006f46b388df2bbe955cf46f67ca05dce49babeec5  skills/react-best-practices/SKILL.md
```

### vercel-labs/web-interface-guidelines

```text
6cd1609c9c12233507cdd2ce0d32e9a721e3c27494951be06b90090deeeb7af2  LICENSE
d246b026f4f29b5823a9cc857f9edf3d2507002e055e32040cadeaf3b38e0234  command.md
c106139dc230925ef98cfcfc2149a17679a50e331d6afff358120cafcd72588a  install.sh
```

### reactjs/react.dev

```text
61b098d905d9799fc4f4625b476dac117630a1740a02e032594ff2fccbbb6206  LICENSE-DOCS.md
26e267b2614782614cb847a1dcf1874949e752699cd7796d14d802394e59f350  src/content/reference/rules/components-and-hooks-must-be-pure.md
cdd22d857d122f46c6513caeb8b81656942afc0272bcfaed465da3b8d319ba38  src/content/reference/rules/index.md
447a77adf3378683d67444b975284de3b59c635127f613b13d67391fe4b149c6  src/content/reference/rules/react-calls-components-and-hooks.md
807910d5d6430a6e292003f599095728a2026511b9433ecbca2b0b41031f1546  src/content/reference/rules/rules-of-hooks.md
```

### feature-sliced/skills

```text
880557f6c71a5d35d98cf1ef34cf939d67220677be91447945ce49e45eec9cdb  feature-sliced-design/SKILL.md
031d795f4a864e79f3e15429b47cc735a0086d05e3eaf1be82bf5e1837d8b298  feature-sliced-design/references/asset-handling.md
e1bf039c7022fb037d3c0dbfe047a4c718be2ed316687cb9b5715f7efcf8ac9d  feature-sliced-design/references/auth-and-api.md
1f5d95ca209ed59fdb9a5f63e0f8a0a6258872e8831908379c324a2858812000  feature-sliced-design/references/cross-import-patterns.md
926088dc96d9c3d65c89bcc7571fc655012cf328e527df9255681c4a619b1b85  feature-sliced-design/references/excessive-entities.md
cc5d4f7c57560deb12b624fcdf0b21cd8d720408d3a080598bde09966ca6ba72  feature-sliced-design/references/framework-integration.md
f947f6d72b9bea3a3956155553581578848088cb7417d97f7f65a17dcc95bdca  feature-sliced-design/references/growth-walkthrough.md
4b4813b364764622faa1f718bc091b243862ecb1af25584ec92cf162731979a7  feature-sliced-design/references/layer-structure.md
9a8fee41c12cf610eafbde22e6661465bc754d0d773fc63ccce6939fbaf55b53  feature-sliced-design/references/migration-guide.md
b85460b2f5538f56ba3f279723db317ae0e4e21d2e4218f78b8fe4460835f0f2  feature-sliced-design/references/state-management.md
```

### feature-sliced/documentation

```text
4678959fbd3af1ff8dc5ab251d7f2daa3b70b24113217a1a058cb65d9640fb87  LICENSE
```

### JetBrains/go-modern-guidelines

```text
304264c63c5fb4cf3bc22746f1fd8958fc34f69cf1a389f7c7b2182985691bfd  LICENSE
d5f4918c97aa4d8bd5ae4df31ab74dea56175248bd432169677c3ff432888f16  plugin/skills/use-modern-go/SKILL.md
588f5d8e92b8639ca0f92b568a7f881a32531a06112de4bb7705f4fbeede5ae5  plugin/skills/use-modern-go/scripts/VERSION
7bd7bd8c8394e9cdbd290251b143e54639e527d52a1099135f1ba91edb5a677b  plugin/skills/use-modern-go/scripts/run-tool.ps1
a593b2484834fc7d068e7cbe1a09f92b149ed61b9a07556ea50790d95f50a25b  plugin/skills/use-modern-go/scripts/run-tool.sh
```

### golang/go

```text
911f8f5782931320f5b8d1160a76365b83aea6447ee6c04fa6d5591467db9dad  LICENSE
2b23f6295de0f477b584251e85e3e2ad7a0dfca7fa53800b4d89a5c9fafe2227  src/net/http/doc.go
b66f8add8275858ca5bfca1c985374ebff0d31f72970920525913cfcc8effcba  src/net/http/server.go
bb48f8fd36ad46a7d67dfe720dd367a25cdac91739f568830d1b0863ae0255ce  src/testing/testing.go
```

### samber/cc-skills-golang

```text
a6735e3815503be2fc1ae4813758cb3d0c24a5309df508309ce180cf5a4ead58  LICENSE
34889bcf13c1f66125b388cf0abbf5600f1d09ef50ad731f8b266c48efd5d6b3  skills/golang-database/SKILL.md
ef25539fe2670028748d31223d13f7c996696669b9e5a6d243ffc1cda36cdd77  skills/golang-database/references/performance.md
f89c7f6f17a4a21f90e22dd4ff1f9c3bea3d6c6a42de0b4d11869cae206ca678  skills/golang-database/references/scanning.md
81bf4c1c0146ac9c1fb95ec7aba738fef3ad6ab96469f6945ac84ecff6099d67  skills/golang-database/references/testing.md
f5a2ccec4d0f8a6f94529e178dfc711f96f7768ce32695060f9cb8084d733819  skills/golang-database/references/transactions.md
83fab14518ea25947732f5848e96f41cc1a07da0972be22f9fec3e2838aabcbc  skills/golang-database/evals/evals.json
```

### jackc/pgx

```text
467f95e074fe23079a5623ed652619682692041b8551da27e3c2ddb9659a1507  LICENSE
139b952a1bd4ebd5e21021675965de7cb549740c9e142fbd3b8538e25f8068ab  pgxpool/doc.go
cee6d936a554300069ec798349e936f91bd89c34d8167dc8f2e209b3076bce3b  pgxpool/pool.go
bf7ae13266452db9fd3f947f726f9c9015a947c62147979e66b31a97987eda3a  pgxpool/tx.go
```

### postgres/postgres

```text
3d6af92ff8a4c2cdf69afb1cf44edea727922f5cd0cf8b5f72b11cdecac8fdfd  COPYRIGHT
b0dafb2a3fd2d9204deb075ed2cb2d74b6496523bb5d4867a2f4a3d9758a6314  doc/src/sgml/mvcc.sgml
cea060a26fddc0b9b401e1a478941854d7e4bd9c1340f1d91f4beaa8a17207ed  doc/src/sgml/ddl.sgml
```

### bergside/awesome-design-skills

```text
56e2dc0100744b958d87e5fc790f4e5ed2b5f483d6f2cbade4b6f7a0f5a03862  LICENSE
173b515779ea215fe6b27eb19e742003ceabda29caae91ae94accb76dba58665  skills/neumorphism/DESIGN.md
febede46065b3ff832f37dc73ee424276825ae83fa228e7cab9ce60e724433b5  skills/neumorphism/SKILL.md
```

### microsoft/playwright

```text
45873d00a0dd243596deb4aa23b2493b3d1f0671921bf2538ea431d7380220eb  LICENSE
785e6244815ed457ceb0a9109e0ead34a114fd89b09c0689174a5b421eed8512  docs/src/best-practices-js.md
```

### google/eng-practices

```text
11dbf7126ae9794e4a7dc54334f3c82a67efcf22df888d396dc2ed707b2a3f9b  LICENSE
35118ebf2eec64df1f3b26897dcd3b0a575959479d7b7198adf53585efa131eb  review/reviewer/comments.md
06299c5d45d89545f612b5fb3beca928ffe6663ae1db5c028da32d6110121ee1  review/reviewer/index.md
0a6643fc4ce2bc73e4d7a4ac01df694085adf9bd70cb499c5e8645dfd8c1f839  review/reviewer/looking-for.md
6742ba45208ef35af6dd5d0a70529ef5f489cfbb96fa673eb5e29f30600007ac  review/reviewer/navigate.md
a6eeefeee0f786c57f74b69125605f08eb2d948daed7cce001b4fa56d0f82963  review/reviewer/pushback.md
06d02508ad748ed983d292d0494d5ed108f85c9482494cdc9ca73738e3767dca  review/reviewer/speed.md
c37144f9f8880092c3d48cd22a4e4ce30dbdefa4f4b2612a3c37b2a4bd838ae2  review/reviewer/standard.md
```

### aws-samples/sample-codex-agent-team

```text
81b658847a03732d83d7cd39948112d7c0dd236cff31bb9ce2f6813863f8c1cd  LICENSE
98a1ddea1551b6602a9173c29f48e00cdffa38a0300cf088e2c2eceb096c3cbf  README.md
d32976b77dd97c7837777595fe677272f159133c423f388d4c695240384cf5e4  .codex/config.toml
807e54f380736c6bde0e6cdb025c3142c78fea1590d85311d28cf3ee726c2fac  .codex/hooks.json
a5255d58e34c6c3a28e5184104c17a7c63475a081ee1e09fe73a55985fa18180  .codex/agents/coding-agent.toml
395634bc19aea9ea3ec6f81414e7fb86213c72b5b012bffde5d0d5627f90c82a  .codex/agents/devops-agent.toml
2762484367a8b6b40eea7970cae8be56626a9d042a76ee9070d2cddbaf97f722  .codex/agents/fullstack-agent.toml
dc8f3b4204a14da63a32537bf14a044bd7053fe5505c1c88a62bf7500dd35df4  .codex/agents/review-agent.toml
f60dfd1493499a14a3b27d9ade51d192d75f28865edcaa775d5ca939ee315a54  .codex/agents/review-lite-agent.toml
16876017bf42274c4dacd6b2ec00847c63438a64edb26733af3a1c5d3ba8e445  .codex/agents/sa-agent.toml
86f17c0434d9f6ffde10e6413454298970d3c20f314ca130a20f931423337f72  .codex/hooks/session_start.py
7e92c38407e7775a86474e3ae122e081c459b01323b719f822ed0c4a6e108548  .codex/hooks/subagent_lifecycle.py
517a869feaff45f98dcd5cfbdc2296f055e0d7f2b6417aa1efc3dd8fbc7ba98f  .codex/rules/codex-agent-team.rules
667dc284f585496f79d7d5b308a46d6cb5bf296572c1de7df84e021005d45b43  scripts/install_personal_plugin.py
```

### VoltAgent/awesome-codex-subagents

```text
6d4bdc9a9cf30e7beb593475fdcdbf29f981ea6bd7923f202866145409f87b44  LICENSE
81110af37654a0ea3ba5b38a8f144d54f6a916c89a7776b95b59cb2378f6bbeb  README.md
```

### andongmin94/neumorphism-ui

```text
2e07b2bcef866f4a5aa5ff78f428bd125d6c6af913119ce485a700a8c0489d0b  LICENSE
841681a8204e0f20c74295df1fdb50e116be25a363c4a82797056eb5060f092d  README.md
```

### Next.js 16.5.3, OpenAI и W3C

```text
ee765244e2d59f5234d474f62e0766fa0c8b99af967fdd4c0cb8dcb0c76ea224  frontend/node_modules/next/license.md
4c97a204e30799442dc772394686bec867055af976cef307ff2228dbe40f1824  frontend/node_modules/next/dist/docs/app/guides/ai-agents/index.md
01486b8630b71f5a77c1d58849773740765eecfeefd1cb6fd2d8ea0f7bd77dc9  frontend/node_modules/next/dist/docs/app/getting-started/server-and-client-components.md
b37c5e75a29822b99527cd03ecaa7324f0451b958759bffe9c2547f3477300e0  frontend/node_modules/next/dist/docs/app/guides/testing/index.md
6e8b5d16eb14126367ddc6d05fafe2f0fb847db126cdadc01a98919b19791856  codex-config-reference.md
baccaf46d742b71e6c5fce89f3eb0d3d9769f4542dd84c5687fa470454561bb2  codex-subagents.md
6e3c5fe397257cae509a2fb4752b73062cf8cbeb92c2cec618989b17e4cf7057  WCAG22.html
```

## Как проводилась проверка

1. Снимки отдельных файлов загружались как данные во временный каталог за пределами проекта и путей обнаружения инструкций. GitHub API использован для получения снимков, дерева и типов файлов. Для полученных деревьев сверены идентификаторы Git-объектов выбранных файлов. Ссылки из материалов и архивы не раскрывались автоматически.
2. Локальная проверка текстов искала управляющие символы, двунаправленное форматирование, невидимые разделители, команды в комментариях, скрытую HTML/CSS-разметку, типовые признаки закодированного выполнения, подмены инструкций и учётных данных. Ручная проверка отобранного содержимого сопоставляла инструкции с проектным процессом и учитывала сетевые обращения, команды, места записи, зависимости и условия запуска. Скрипты и фрагменты анализировались статически.
3. Срабатывания разобраны по контексту. В Vercel отмечен пример неразрывного пробела в HTML-сущности. В FSD отмечены теги сценариев в примерах Vue. В справочнике OpenAI отмечены буквальная разметка и описание механизма получения токена внешнего провайдера. У W3C есть служебная разметка, CSS и метаданные публикации. Использовался текст выбранных критериев и их метаданные, а оформление страницы, примеры кода и внешние ресурсы в проект не переносились.
4. Готовые роли, навыки и инструменты Harzha проверяются локально командой `python3 scripts/audit-agents.py`. Она проверяет два безопасных примера в памяти, скрытый Unicode-символ и спрятанную инструкцию. Примеры не записываются в активные файлы. Дополнительные файлы можно передать позиционными аргументами, `--hashes` печатает SHA-256. Проверка выводит места и категории срабатываний без самих найденных строк и возвращает ненулевой статус при срабатывании или ошибке чтения.

Охват ограничен перечисленными файлами и рассмотренными частями документации. Открытие страницы и наличие лицензии не заменяют просмотр исходного файла и вложенных материалов. Проверка эвристическая, возможны ложные срабатывания и пропуски. Она не доказывает отсутствие намеренно замаскированной инструкции или секрета. В область проверки не входят все исходники, графы зависимостей и выпуски перечисленных проектов.

## Повторный аудит

При смене версии, SHA, лицензии, файла или назначения источника заново зафиксируй происхождение и состав. Подготовь изолированный каталог, сначала проверь типы файлов и пути, затем сверь SHA-256 и сравни содержимое с указанным снимком. Проверь новые ссылки, вложенные инструкции, комментарии, скрипты, зависимости, разрешения, сетевые обращения и содержимое архивов перед возможным использованием. Непроверяемые материалы исключи. Зафиксируй решение и ограничения здесь, после чего повтори локальную проверку файлов Harzha и содержательное ревью изменений.
