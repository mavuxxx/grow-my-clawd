const pet = document.getElementById('pet')
const face = document.getElementById('face')
const fill = document.getElementById('fill')
const fullnessValue = document.getElementById('fullnessValue')
const ageValue = document.getElementById('ageValue')
const accessoriesEl = document.getElementById('accessories')
const btnStomach = document.getElementById('btnStomach')
const critical = document.getElementById('critical')
const criticalTimeVal = document.getElementById('criticalTimeVal')

const API = window.electronAPI
if (!API) {
  alert('Electron API не доступен. Запустите приложение через electron.')
}

// ---------------------------------------------------------------------------
// Визуальное состояние питомца (движение и флип спрайта)
// ---------------------------------------------------------------------------
let state = null
let x = 10
let dir = 1
let speed = 1.0
let flipped = false

const PET_W = 150
const PET_H = 110
const PAD = 10

function setVisualMode(name) {
  pet.className = 'pet ' + name + (flipped ? ' flipped' : '')
}

// движение только в режиме ходьбы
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
  setVisualMode(p.mode)

  // охватник клика поверх спрайта (координаты экрана)
  const spriteX = Math.round(x + 30)
  const spriteY = Math.round(window.innerHeight - PET_H + 8)
  API.setInteractionBounds({ x: spriteX, y: spriteY, w: 90, h: 94 })

  // сохраняем направление в общем состоянии
  if (p.flipped !== flipped) {
    p.flipped = flipped
    API.saveState(state)
  }
}

function animate() {
  updateMovement()
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)

// ---------------------------------------------------------------------------
// Отрисовка состояния из state.json
// ---------------------------------------------------------------------------
function render(st) {
  state = st
  const p = st.pet
  const f = Math.round(clamp(p.fullness, 0, 100))
  fill.style.width = f + '%'
  fill.className = 'fill' + (f <= 25 ? ' critical' : f <= 45 ? ' low' : '')
  fullnessValue.textContent = f + '%'

  const y = Math.max(0, p.ageYears)
  ageValue.textContent = y.toFixed(1) + ' лет'

  const scale = 1 + Math.min(y, 6) * 0.055
  pet.style.transform = (flipped ? 'scaleX(-1) ' : '') + 'scale(' + scale + ')'

  accessoriesEl.innerHTML = (p.accessories || []).map((a) => {
    const emoji = { 'badge-1y': '🎓', 'badge-2y': '👑', 'badge-3y': '🦾' }[a] || '✨'
    return `<span class="accessory" title="${a}">${emoji}</span>`
  }).join('')

  if (p.critical) {
    critical.classList.remove('hidden')
    const remaining = Math.max(0, p.critical.deadline - Date.now())
    const m = Math.floor(remaining / 60000)
    const s = Math.floor((remaining % 60000) / 1000)
    criticalTimeVal.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
  } else {
    critical.classList.add('hidden')
  }
}

function clamp(v, mn, mx) { return Math.min(mx, Math.max(mn, v)) }

// ---------------------------------------------------------------------------
// Клики / поглаживания по сплайту (приходят из окна-охватника)
// ---------------------------------------------------------------------------
API.onPetInteraction((action) => {
  if (action.type === 'contextmenu') {
    API.openStomach()
    return
  }
  if (action.type === 'click' || action.type === 'stroke') {
    pet.classList.remove('happy')
    void pet.offsetWidth
    pet.classList.add('happy')
    API.sendAction(action.type) // основной процесс сделает режим "happy" на 2 сек
  }
})

// правый клик по питомцу — желудок
pet.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  API.openStomach()
})

// кнопка желудка
btnStomach.addEventListener('click', () => API.openStomach())

// ---------------------------------------------------------------------------
// Кормление файлами: drag & drop на питомца
// ---------------------------------------------------------------------------
window.addEventListener('dragover', (e) => {
  e.preventDefault()
  document.body.classList.add('drop-ready')
})
window.addEventListener('dragleave', (e) => {
  e.preventDefault()
  document.body.classList.remove('drop-ready')
})
window.addEventListener('drop', async (e) => {
  e.preventDefault()
  document.body.classList.remove('drop-ready')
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
