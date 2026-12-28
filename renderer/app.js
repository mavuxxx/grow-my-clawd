const pet = document.getElementById('pet')
const face = document.getElementById('face')
const accessoriesEl = document.getElementById('accessories')
const hud = document.getElementById('hud')
const hudFill = document.getElementById('hudFill')
const hudFullness = document.getElementById('hudFullness')
const hudAge = document.getElementById('hudAge')
const hudBtnStomach = document.getElementById('hudBtnStomach')
const hudBtnHide = document.getElementById('hudBtnHide')
const hudCritical = document.getElementById('hudCritical')
const hudCriticalTimeVal = document.getElementById('hudCriticalTimeVal')

const API = window.electronAPI
if (!API) {
  alert('Electron API не доступен. Запустите приложение через electron.')
}

// ---------------------------------------------------------------------------
// Состояние и движение питомца
// ---------------------------------------------------------------------------
let state = null
let x = 20
let dir = 1
let speed = 1.0
let flipped = false

const PET_W = 220
const PET_H = 160
const PAD = 20

let isHovering = false

function setIgnoreMouse(ignore, options) {
  if (isHovering && !ignore) return   // уже разрешены клики — не спамим IPC
  if (!isHovering && ignore) return   // уже заблокированы — не спамим IPC
  API.setIgnoreMouseEvents(ignore, options || { forward: true })
}

function enableClicks() {
  if (isHovering) return
  isHovering = true
  setIgnoreMouse(false)
}
function disableClicks() {
  if (!isHovering) return
  isHovering = false
  setIgnoreMouse(true, { forward: true })
}

function setVisualMode(name) {
  pet.className = 'pet ' + name + (flipped ? ' flipped' : '')
}

function updateMovement() {
  if (!state) return
  const p = state.pet
  const maxX = window.innerWidth - PET_W - PAD
  if (p.mode === 'walking') {
    x += dir * speed
    if (x <= PAD) { x = PAD; dir = 1; flipped = false }
    else if (x >= maxX) { x = maxX; dir = -1; flipped = true }
  }
  pet.style.left = Math.round(x) + 'px'

  const scale = 1 + Math.min(Math.max(0, p.ageYears), 6) * 0.055
  pet.style.transform = (flipped ? 'scaleX(-1) ' : '') + 'scale(' + scale + ')'
  setVisualMode(p.mode)

  if (p.flipped !== flipped) {
    p.flipped = flipped
    API.sendAction('saveState') // не используется — просто комментарий
  }
}

function animate() {
  updateMovement()
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)

// ---------------------------------------------------------------------------
// Отрисовка питомца + HUD из state.json
// ---------------------------------------------------------------------------
function render(st) {
  state = st
  const p = st.pet
  const f = Math.round(clamp(p.fullness, 0, 100))

  // HUD widget
  hudFill.style.width = f + '%'
  hudFill.className = 'hud-fill' + (f <= 25 ? ' critical' : f <= 45 ? ' low' : '')
  hudFullness.textContent = f + '%'

  const y = Math.max(0, p.ageYears)
  hudAge.textContent = y.toFixed(1) + ' лет'

  // критический голод — ओवरлей над питомцем + в HUD
  const critOverlay = document.querySelector('.pet-critical-overlay')
  if (p.critical) {
    if (!critOverlay) {
      const ov = document.createElement('div')
      ov.className = 'pet-critical-overlay'
      ov.innerHTML = '<div>&#9888; КРИТИЧЕСКИЙ ГОЛОД</div><div id="petCritTime">Кормите до сброса: <span id="petCritTimeVal">30:00</span></div>'
      pet.parentNode.insertBefore(ov, pet)
    }
    const remaining = Math.max(0, p.critical.deadline - Date.now())
    const m = Math.floor(remaining / 60000)
    const s = Math.floor((remaining % 60000) / 1000)
    const timeStr = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
    const petCritTimeVal = document.getElementById('petCritTimeVal')
    if (petCritTimeVal) petCritTimeVal.textContent = timeStr
    hudCritical.classList.remove('hidden')
    hudCriticalTimeVal.textContent = timeStr
  } else {
    const ov = document.querySelector('.pet-critical-overlay')
    if (ov) ov.remove()
    hudCritical.classList.add('hidden')
  }

  // аксессуары
  accessoriesEl.innerHTML = (p.accessories || []).map((a) => {
    const emoji = { 'badge-1y': '🎓', 'badge-2y': '👑', 'badge-3y': '🦾' }[a] || '✨'
    return `<span class="accessory" title="${a}">${emoji}</span>`
  }).join('')
}

function clamp(v, mn, mx) { return Math.min(mx, Math.max(mn, v)) }

// ---------------------------------------------------------------------------
// Показ/скрытие HUD-виджета
// ---------------------------------------------------------------------------
function showHud() { hud.classList.add('visible') }
function hideHud() { hud.classList.remove('visible') }

// ---------------------------------------------------------------------------
// Кликскруз: по умолчанию клики проходят сквозь окно.
// При наведении на спрайт или HUD — разрешаем клики (setIgnoreMouseEvents false).
// При уходе — возвращаем forward: true.
// ---------------------------------------------------------------------------
function enableClicks() { API.setIgnoreMouseEvents(false) }
function disableClicks() { API.setIgnoreMouseEvents(true, { forward: true }) }

// наведение на питомца
pet.addEventListener('mouseenter', enableClicks)
pet.addEventListener('mouseleave', disableClicks)

// наведение на HUD
hud.addEventListener('mouseenter', enableClicks)
hud.addEventListener('mouseleave', disableClicks)

// ---------------------------------------------------------------------------
// Поглаживания и клики по питомцу
// ---------------------------------------------------------------------------
pet.addEventListener('mousedown', (e) => {
  if (e.button === 0) {
    // левый клик — поглаживание
    pet.classList.remove('happy')
    void pet.offsetWidth
    pet.classList.add('happy')
    API.sendAction('click')
  }
})

// правый клик — показать HUD (и открыть желудок приもう一度? здесь — показать HUD)
pet.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  showHud()
  API.sendAction('openStomach')
})

// HUD кнопки
hudBtnStomach.addEventListener('click', () => {
  API.sendAction('openStomach')
})
hudBtnHide.addEventListener('click', () => {
  hideHud()
})

// ---------------------------------------------------------------------------
// Кормление файлами: drag & drop на питомца / любое место окна
// dragenter/dragover на уровне window — разрешаем приём дропа, не забивая
// главный процесс лишними вызовами (класс drop-over добавляется один раз).
// ---------------------------------------------------------------------------
let isDragging = false
function markDropReady() {
  if (isDragging) return
  isDragging = true
  document.body.classList.add('drop-ready', 'drop-over')
}
function clearDropReady() {
  if (!isDragging) return
  isDragging = false
  document.body.classList.remove('drop-ready', 'drop-over')
}

window.addEventListener('dragenter', (e) => { e.preventDefault(); markDropReady() })
window.addEventListener('dragover', (e) => { e.preventDefault(); markDropReady() })
window.addEventListener('dragleave', (e) => { e.preventDefault(); clearDropReady() })
window.addEventListener('drop', async (e) => {
  e.preventDefault()
  clearDropReady()
  const items = Array.from(e.dataTransfer.items).filter((it) => it.kind === 'file')
  for (const item of items) {
    const file = item.getAsFile()
    if (!file || !file.path) continue
    const res = await API.feedFile({
      path: file.path,
      name: file.name,
      size: file.size || 0
    })
    if (!res.ok) {
      alert('Не удалось съесть файл: ' + (res.error || 'неизвестная ошибка'))
    }
  }
})

// ---------------------------------------------------------------------------
// Подписка на состояние
// ---------------------------------------------------------------------------
API.onStateUpdate((st) => {
  render(st)
})
