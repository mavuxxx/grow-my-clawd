Отчёт Исполнителя — цикл исправления визуала и оконного режима (запрос пользователя, 28.12.2026)

Выполнено:
- main.js: одно окно питомца вместо отдельных окон клика/HUD. Параметры окна: transparent: true, frame: false, hasShadow: false, alwaysOnTop: true, skipTaskbar: true, resizable: false, focusable: false, fullscreenable: false; ширина экрана × 220 px, позиция по нижнему краю рабочей зоны (y = workAreaHeight - 220). Вызваны petWin.setMenu(null) и petWin.removeMenu() (нет панели File/Edit/View/Window Help), то же самое для окна желудка. По умолчанию petWin.setIgnoreMouseEvents(true, { forward: true }) — клики проходят сквозь пустое место на рабочий стол. Вызовы openDevTools() удалены. Добавлен IPC set-ignore-mouse-events для переключения кликскруза из рендерера. Окно желудка тоже frameless/transparent/без тени/без меню.
- renderer/style.css: html, body { background: transparent !important; overflow: hidden; }; спрайт Claw'd 200×160 px при bottom: 40 px / left: 20 px в окне высотой 220 px — не обрезан по краям (отступы сверху/снизу); анимации ходьбы, зевоты, сна со Zzz, реакция на поглаживание (румянец, подсказка). HUD-виджети: position absolute top:16px right:20px, rgba(22,22,22,0.72), backdrop-filter blur(8px), border-radius 14px, display:none по умолчанию, класс .visible показывает.
- renderer/app.js: кликскруз по умолчанию; mouseenter на спрайт/HUD → setIgnoreMouseEvents(false), mouseleave → true с forward: true; левый клик → happy-реакция + sendAction('click'); ПКМ → показ HUD + открытие желудка; кнопки HUD «Желудок» (открыть желудок) и «Скрыть» (скрыть HUD); Drag&Drop файлов на окно → feedFile.
- renderer/index.html: одно окно — спрайт питомца + встроенный HUD-виджети (сытость %, возраст, кнопки Желудок/Скрыть, критический голод). Отдельные окна click.html/hud.html и preload-click.js удалены.
- preload.js: упрощённый API (getState, feedFile, returnFile, digestFile, openStomach, onStateUpdate, sendAction, setIgnoreMouseEvents) через contextBridge, nodeIntegration: false, contextIsolation: true.
- package.json: версия 0.1.1; NSIS-опции на верхнем уровне build: oneClick: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, perMachine: false, arch x64.

Проверка:
- npm start — приложение запускается без ошибок (окно прозрачное, frameless, без меню и DevTools).
- Локальная сборка NSIS: Grow My Clawd Setup 0.1.1.exe (~91,5 МБ), oneClick=false, perMachine=false — в dist/.
- Коммит 8101f46 + тег v0.1.1 пушнуты в origin/main.
- GitHub Actions run 52354964342 (тег v0.1.1) — success. Релиз v0.1.1 опубликован (не черновик) с ассетами: Grow-My-Clawd-Setup-0.1.1.exe, .blockmap, latest.yml.
- Все 8 задач TASKS.md помечены [x].

Замечаний к коду/визуалу/CI нет.
