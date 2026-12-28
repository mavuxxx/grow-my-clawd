const API = window.electronAPI
const list = document.getElementById('list')
const ageEl = document.getElementById('age')
const fullEl = document.getElementById('fullness')
const btnClose = document.getElementById('btnClose')
const card = document.getElementById('card')
const backdrop = document.getElementById('backdrop')

function closeWindow() {
  try { window.close() } catch (e) { /* ignore */ }
}

// кнопка закрытия ✕
btnClose.addEventListener('click', (e) => {
  e.preventDefault()
  e.stopPropagation()
  closeWindow()
})

// клик мимо карточки — закрываем окно
backdrop.addEventListener('click', closeWindow)
card.addEventListener('click', (e) => e.stopPropagation())

// Escape — закрываем окно
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeWindow()
})

function fmtSize(bytes) {
  if (bytes < 1024) return bytes + ' Б'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' КБ'
  return (bytes / (1024 * 1024)).toFixed(1) + ' МБ'
}
function escapeHtml(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function render(st) {
  const p = st.pet
  ageEl.textContent = p.ageYears.toFixed(1) + ' лет'
  fullEl.textContent = Math.round(clamp(p.fullness, 0, 100)) + '%'
  const entries = Array.isArray(st.stomach) ? st.stomach : []
  if (entries.length === 0) {
    list.innerHTML = "<div class=\"empty\">Желудок пуст. Перетащите файл на Claw'd, чтобы покормить его.</div>"
    return
  }
  list.innerHTML = entries.map((e) => `
    <div class="entry">
      <div class="entry-info">
        <div class="entry-name">${escapeHtml(e.name)}</div>
        <div class="entry-meta">${fmtSize(e.size)} \u2022 сытость +${e.fullnessGiven}% \u2022 ${new Date(e.storedAt).toLocaleString()}</div>
        <div class="entry-meta path">Исходный путь: ${escapeHtml(e.originalPath)}</div>
      </div>
      <div class="entry-actions">
        <button class="btn-return" data-id="${escapeHtml(e.id)}">Достать и вернуть</button>
        <button class="btn-digest" data-id="${escapeHtml(e.id)}">Переварить навсегда</button>
      </div>
    </div>
  `).join('')
  list.querySelectorAll('.btn-return').forEach((b) => {
    b.onclick = () => doReturn(b.dataset.id)
  })
  list.querySelectorAll('.btn-digest').forEach((b) => {
    b.onclick = () => doDigest(b.dataset.id)
  })
}

function clamp(v, mn, mx) { return Math.min(mx, Math.max(mn, v)) }

async function doReturn(id) {
  if (!confirm('Вернуть файл на исходный путь? Сытость Claw\u2019d уменьшится на величину, которую этот файл давал.')) return
  const res = await API.returnFile(id)
  if (!res.ok) alert('Ошибка: ' + (res.error || 'неизвестная ошибка'))
}

async function doDigest(id) {
  if (!confirm('Удалить файл из желудка навсегда?')) return
  const res = await API.digestFile(id)
  if (!res.ok) alert('Ошибка: ' + (res.error || 'неизвестная ошибка'))
}

API.onStateUpdate(render)
