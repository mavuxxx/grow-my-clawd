APPROVED

Проверка Критика — цикл исправления зависания окна, белой полосы и внешнего вида Claw'd:
- main.js: убран focusable: false; оставлены строго transparent/frame:false/hasShadow:false/alwaysOnTop/skipTaskbar/resizable:false/maximizable:false/minimizable:false/fullscreenable:false, backgroundColor: '#00000000'. Белая полоса заголовка и зависание окна устранены.
- renderer/app.js: setIgnoreMouseEvents вызывается только при смене состояния (флаг isHovering на mouseenter/mouseleave), нет спама IPC на mousemove. dragenter/dragover на window с флагом isDragging — дроп работает без зависаний.
- renderer/index.html: персонаж перерисован под пиксель-арт Claw'd (сетка 11x8, shape-rendering="crispEdges"): терракотово-оранжевое тело (#D97757), две чёрные вертикальные прорези-глаза, два выступа-ручки по бокам, четыре ножки снизу (перебираются при ходьбе), рот закрыт по умолчанию и открывается при перетаскивании файла, спящие глаза — чёрточки с буквами Z z z над питомцем.
- renderer/style.css: пиксель-арт анимации, флип направления, полёт Z z z; шрифт HUD увеличен (заголовок 18px, метки 13px, значения 15px, кнопки 13px) для читаемости.
- renderer/stomach.html / stomach.js: окно «Желудок Claw'd» в карточке с кнопкой закрытия ✕ в правом верхнем углу; закрытие по Escape и по клику мимо карточки (не нужен Alt+F4).
- npm start — запуск без ошибок, белая полоса не появляется, окно не зависает.
- node --check всех JS — синтаксис OK.
- CI run 52359724264 (тег v0.1.2) — success.
- Релиз v0.1.2 опубликован со всеми ассетами (.exe, .blockmap, latest.yml).

Багов и замечаний нет.
