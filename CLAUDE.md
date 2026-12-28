# CLAUDE.md — информация о пользователе (проект Grow My Clawd)

## Общее
- Язык общения: русский
- Рабочая директория: `D:\Projects\grow-my-clawd` (строго на диске D:, не трогать диск C:)
- Кэши npm, electron и electron-builder направлены в `D:\Cache` через переменные окружения:
  `npm_config_cache=D:\Cache\npm`, `ELECTRON_CACHE=D:\Cache\electron`,
  `ELECTRON_BUILDER_CACHE=D:\Cache\electron-builder`
- Платформа: Windows 11 Home 10.0.26300 (win32), оболочка: PowerShell/Git Bash
- Модель в этой сессии: Claude Opus 5.6 (`claude-opus-5-6`)
- Дата: 28 декабря 2026 года

## Проекты
- Grow My Clawd — десктопный тамагочи (Electron + electron-builder, NSIS-установщик). Текущая версия: 0.1.0.

## Telegram Bridge (справочно)
Папка: `D:\Projects\my-app\bot/`
- `bot/tg_bridge.py` — в этот проект добавляется команда `/project <имя_папки>` для переключения WORK_DIR между `D:\Projects\my-app` и `D:\Projects\grow-my-clawd`.

## Запреты (защита прокси-сервера fcc-server)
- ЗАПРЕЩЕНО выполнять `Stop-Process -Name python` или `taskkill /IM python.exe` без фильтрации по CommandLine.
- Прокси-сервер fcc-server (socks5://127.0.0.1:10808) работает как процесс python. Безусловное уничтожение всех процессов python убьёт прокси и прервёт соединение бота `bot/tg_bridge.py` с Telegram API.
- Прежде чем убивать процесс python, проверьте CommandLine (`Get-Process | Where-Object { $_.CommandLine -match '<имя скрипта>' }` или `tasklist /v` + `taskkill /PID <PID>` по точному PID). Убивайте только целевой процесс, никогда — все процессы python подряд.

## Роли: Исполнитель и Критик
- **Исполнитель** (`/loop` Шаг А): читает REVIEW.md и TASKS.md. Если в REVIEW.md есть замечания (нет APPROVED) — исправляет их. Иначе берёт одну задачу `[ ]` из TASKS.md, реализует, делает `commit` + `push`, пишет отчёт в REVIEW.md (удаляя APPROVED).
- **Критик** (`/loop` Шаг Б): беспощадный QA-критик. Код менять ЗАПРЕЩЕНО. Проверяет последний коммит, логику, соответствие TASKS.md и CI. **Запрещено создавать замечания из-за несовпадения хеша HEAD или номера коммита в метаданных REVIEW.md / TASKS.md.** Пишет баги в REVIEW.md, либо пишет `APPROVED` в первой строке, если всё идеально. Критик проверяет только код/функциональность/CI.
- Пауза между шагами: `sleep 20` (защита от лимита 429 NVIDIA NIM / free-claude-code 40 запросов/мин).
- При ошибке API 429 — делать `sleep 20` и повторять попытку.

## TASKS.md / REVIEW.md
- `TASKS.md` — очередь задач со статусами `[ ]` и `[x]`.
- `REVIEW.md` — буфер обмена между Исполнителем и Критиком.
