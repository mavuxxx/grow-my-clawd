const pet = document.getElementById('pet')
const face = document.getElementById('face')
const accessoriesEl = document.getElementById('accessories')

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

  // охватник клика поверх спрайта (координаты экрана); шлём только при изменении
  const bounds = {
    x: Math.round(x + 30),
    y: Math.round(window.innerHeight - PET_H + 8),
    w: 90,
    h: 94
  }
  if (!updateMovement.lastBounds ||
      updateMovement.lastBounds.x !== bounds.x ||
      updateMovement.lastBounds.y !== bounds.y) {
    updateMovement.lastBounds = bounds
    API.setInteractionBounds(bounds)
  }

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
// Отрисовка питомца из state.json (без HUD — тот в отдельном окне)
// ---------------------------------------------------------------------------
function renderPet(st) {
  state = st
  const p = st.pet

  if (p.critical) pet.classList.add('critical')
  else pet.classList.remove('critical')

  accessoriesEl.innerHTML = (p.accessories || []).map((a) => {
    const emoji = { 'badge-1y': '🎓', 'badge-2y': '👑', 'badge-3y': '🦾' }[a] || '✨'
    return `<span class="accessory" title="${a}">${emoji}</span>`
  }).join('')
}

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
    API.sendAction(action.type)
  }
})

// правый клик по питомцу — желудок
pet.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  API.openStomach()
})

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
// Подписка на состояние (только визуальная часть питомца)
// ---------------------------------------------------------------------------
API.onStateUpdate((st) => {
  renderPet(st)
})
