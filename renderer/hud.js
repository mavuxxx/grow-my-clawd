const API = window.electronAPI
const fill = document.getElementById('fill')
const fullnessValue = document.getElementById('fullnessValue')
const ageValue = document.getElementById('ageValue')
const critical = document.getElementById('critical')
const criticalTimeVal = document.getElementById('criticalTimeVal')
const btnStomach = document.getElementById('btnStomach')

function clamp(v, mn, mx) { return Math.min(mx, Math.max(mn, v)) }

function render(st) {
  const p = st.pet
  const f = Math.round(clamp(p.fullness, 0, 100))
  fill.style.width = f + '%'
  fill.className = 'fill' + (f <= 25 ? ' critical' : f <= 45 ? ' low' : '')
  fullnessValue.textContent = f + '%'

  const y = Math.max(0, p.ageYears)
  ageValue.textContent = y.toFixed(1) + ' лет'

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

btnStomach.addEventListener('click', () => API.openStomach())

API.onStateUpdate(render)
