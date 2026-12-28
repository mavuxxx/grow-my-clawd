const { app, BrowserWindow, ipcMain, screen } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const crypto = require('node:crypto')

const isDev = process.env.NODE_ENV === 'development' || !process.packaged

// ---------------------------------------------------------------------------
// Директория хранения состояния:
// - рядом с exe (после установки на диск пользователя) или в папке проекта (dev),
// - с фолбэком на userData, если рядом с exe нет прав на запись.
// state.json и папка stomach/ живут именно здесь.
// ---------------------------------------------------------------------------
function baseAppDir() {
  return isDev ? path.resolve(__dirname) : path.dirname(process.execPath)
}

let storageRoot = null
function getStorageRoot() {
  if (storageRoot) return storageRoot
  const candidates = [baseAppDir()]
  try { candidates.push(app.getPath('userData')) } catch (e) { /* userData недоступен до ready */ }
  for (const root of candidates) {
    if (!root) continue
    const test = path.join(root, '.gmc-write-test')
    try {
      fs.mkdirSync(test, { recursive: true })
      fs.rmdirSync(test)
      storageRoot = root
      return root
    } catch (e) {
      continue
    }
  }
  storageRoot = baseAppDir()
  return storageRoot
}

function statePath() { return path.join(getStorageRoot(), 'state.json') }
function stomachDir() { return path.join(getStorageRoot(), 'stomach') }

// ---------------------------------------------------------------------------
// Константы баланса тамагочи (реальное время, таймеры считаются по timestamp)
// ---------------------------------------------------------------------------
const HUNGER_CYCLE_HOURS = 6     // полный цикл голода 100% -> 0% = 6 реальных часов
const YEAR_HOURS = 12            // 1 год жизни Claw'd = 12 реальных часов
const CRITICAL_MINUTES = 30      // льготный таймер критического голода

// Автономное поведение питомца (зев, сон, простой) между прогулками
let nextModeSwitch = 2000 + Math.random() * 4000   // когда попробовать сменить режим
let modeUntil = 0                                  // до какого момента текущий не-ходячий режим

const DEFAULT_STATE = {
  pet: {
    birthTimestamp: Date.now(),
    lastTick: Date.now(),
    ageYears: 0,
    fullness: 100,
    mode: 'walking',      // walking | idle | yawning | sleeping | eating | happy | critical
    accessories: [],
    flipped: false
  },
  stomach: [],
  meta: { version: 1, lastSave: 0, gameOverAt: null, rescued: [], lost: [] }
}

function clamp(v, min, max) { return Math.min(max, Math.max(min, v)) }

// ---------------------------------------------------------------------------
// Работа с state.json (атомарная запись через tmp + rename)
// ---------------------------------------------------------------------------
function loadState() {
  try {
    const raw = fs.readFileSync(statePath(), 'utf8')
    const st = JSON.parse(raw)
    const merged = JSON.parse(JSON.stringify(DEFAULT_STATE))
    if (st.pet) merged.pet = { ...merged.pet, ...st.pet }
    if (Array.isArray(st.stomach)) merged.stomach = st.stomach
    if (st.meta) merged.meta = { ...merged.meta, ...st.meta }
    return merged
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT_STATE))
  }
}

function saveState(st) {
  st.meta.lastSave = Date.now()
  const dir = path.dirname(statePath())
  fs.mkdirSync(dir, { recursive: true })
  fs.mkdirSync(stomachDir(), { recursive: true })
  const tmp = statePath() + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(st, null, 2), 'utf8')
  fs.renameSync(tmp, statePath())
}

// ---------------------------------------------------------------------------
// Таймеры жизни (считаются по реальным часам, идут даже при закрытом приложении)
// ---------------------------------------------------------------------------
function tickState(st) {
  const now = Date.now()
  const last = st.pet.lastTick || st.pet.birthTimestamp
  const elapsed = Math.max(0, now - last)
  if (elapsed > 0) {
    const lost = (elapsed / 1000 / 3600) * (100 / HUNGER_CYCLE_HOURS)
    st.pet.fullness = clamp(st.pet.fullness - lost, 0, 100)
    st.pet.ageYears = (now - st.pet.birthTimestamp) / (YEAR_HOURS * 3600 * 1000)
    st.pet.lastTick = now
  }
  if (st.pet.fullness <= 0 && !st.pet.critical) {
    st.pet.critical = { since: now, deadline: now + CRITICAL_MINUTES * 60 * 1000 }
  }
  if (st.pet.fullness > 0 && st.pet.critical) {
    delete st.pet.critical
  }
  return st
}

function petAccessories(st) {
  const acc = Array.from(st.pet.accessories || [])
  const y = Math.floor(st.pet.ageYears)
  if (y >= 1 && !acc.includes('badge-1y')) acc.push('badge-1y')
  if (y >= 2 && !acc.includes('badge-2y')) acc.push('badge-2y')
  if (y >= 3 && !acc.includes('badge-3y')) acc.push('badge-3y')
  return acc
}

// ---------------------------------------------------------------------------
// Безопасность путей при кормлении
// ---------------------------------------------------------------------------
const SYSTEM_DIRS = [
  process.env.WINDIR || 'C:\\Windows',
  'C:\\Program Files',
  'C:\\Program Files (x86)',
  'C:\\ProgramData',
  'C:\\$Recycle.Bin',
  'C:\\System Volume Information'
].filter(Boolean)

function isForbidden(p) {
  const abs = path.resolve(p).toUpperCase()
  // корень диска (C:\) — нельзя
  if (/^[A-Z]:\\$/.test(abs)) return true
  // сама папка приложения и всё внутри неё
  const appDir = baseAppDir().toUpperCase()
  if (abs === appDir || abs.startsWith(appDir + '\\')) return true
  // системные папки Windows
  for (const d of SYSTEM_DIRS) {
    const du = d.toUpperCase()
    if (abs === du || abs.startsWith(du + '\\')) return true
  }
  return false
}

function uniquePath(p) {
  if (!fs.existsSync(p)) return p
  const ext = path.extname(p)
  const base = p.slice(0, -ext.length)
  let i = 1
  while (fs.existsSync(`${base} (${i})${ext}`)) i += 1
  return `${base} (${i})${ext}`
}

function moveFile(src, dest) {
  try {
    fs.renameSync(src, dest)
    return
  } catch (e) {
    // кросс-устройство: копируем и удаляем исходник
    fs.copyFileSync(src, dest)
    fs.unlinkSync(src)
  }
}

// ---------------------------------------------------------------------------
// Сытость за съеденный файл: +5% (мелкие) -> +100% (от 200 МБ)
// ---------------------------------------------------------------------------
function fullnessForFile(sizeBytes) {
  const mb = sizeBytes / (1024 * 1024)
  const given = Math.round(5 + (mb / 200) * 95)
  return clamp(given, 5, 100)
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
}

// ---------------------------------------------------------------------------
// Окна
// ---------------------------------------------------------------------------
let petWin = null
let clickWin = null   // ловит клики по спрайту (главное окно сквозное)
let hudWin = null     // интерактивный HUD (сытость, возраст, кнопка меню)
let stomachWin = null

function createPetWindow() {
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize
  const barHeight = 150
  petWin = new BrowserWindow({
    width: screenW,
    height: barHeight,
    x: 0,
    y: Math.max(0, screenH - barHeight),
    transparent: true,
    frameless: true,
    alwaysOnTop: true,
    focusable: false,
    skipTaskbar: true,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  // Всё, что не спрайт, пропускает клики сквозь окно на рабочий стол
  petWin.setIgnoreMouseEvents(true, { forward: true })
  petWin.setVisibleOnAllWorkspaces(true)
  petWin.loadFile(path.join(__dirname, 'renderer/index.html'))
  if (isDev) petWin.webContents.openDevTools()
  return petWin
}

function createClickWindow() {
  const size = 120
  clickWin = new BrowserWindow({
    width: size,
    height: size,
    transparent: true,
    frameless: true,
    alwaysOnTop: true,
    focusable: false,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload-click.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  // Это окно ловит клики (не сквозное), остальное пропускается主窗口
  clickWin.setIgnoreMouseEvents(false)
  clickWin.loadFile(path.join(__dirname, 'renderer/click.html'))
  return clickWin
}

function setClickWindowBounds(bounds) {
  if (!clickWin || clickWin.isDestroyed()) return
  clickWin.setBounds(bounds)
}

function createHUDWindow() {
  if (hudWin && !hudWin.isDestroyed()) {
    hudWin.focus()
    return hudWin
  }
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize
  hudWin = new BrowserWindow({
    width: 300,
    height: 210,
    x: Math.max(0, screenW - 320),
    y: Math.max(0, screenH - 230),
    transparent: true,
    frameless: true,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  hudWin.loadFile(path.join(__dirname, 'renderer/hud.html'))
  hudWin.on('closed', () => { hudWin = null })
  return hudWin
}

function createStomachWindow() {
  if (stomachWin && !stomachWin.isDestroyed()) {
    stomachWin.focus()
    return stomachWin
  }
  stomachWin = new BrowserWindow({
    width: 560,
    height: 700,
    minWidth: 460,
    minHeight: 400,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  stomachWin.loadFile(path.join(__dirname, 'renderer/stomach.html'))
  stomachWin.on('closed', () => { stomachWin = null })
  return stomachWin
}

// ---------------------------------------------------------------------------
// Широковещание состояния во все окна рендерера
// ---------------------------------------------------------------------------
function broadcast(st) {
  const payload = JSON.parse(JSON.stringify(st))
  if (petWin && !petWin.isDestroyed()) petWin.webContents.send('state-update', payload)
  if (hudWin && !hudWin.isDestroyed()) hudWin.webContents.send('state-update', payload)
  if (stomachWin && !stomachWin.isDestroyed()) stomachWin.webContents.send('state-update', payload)
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------
ipcMain.handle('get-state', () => tickState(loadState()))

ipcMain.on('save-state', (event, st) => {
  saveState(tickState(st))
  broadcast(loadState())
})

ipcMain.handle('feed-file', (event, file) => {
  const st = tickState(loadState())
  const src = file && file.path ? file.path : null
  if (!src || !fs.existsSync(src)) {
    return { ok: false, error: 'файл не найден' }
  }
  let stat
  try { stat = fs.statSync(src) } catch (e) { return { ok: false, error: 'не удалось прочитать файл' } }
  if (!stat.isFile()) return { ok: false, error: 'можно кормить только файлами' }
  if (isForbidden(src)) return { ok: false, error: 'этого нельзя съесть (системная папка/корень диска/приложение)' }

  const given = fullnessForFile(stat.size)
  const id = crypto.randomBytes(8).toString('hex')
  const fileName = `${id}_${path.basename(src)}`
  const dest = path.join(stomachDir(), fileName)
  try {
    moveFile(src, dest)
  } catch (e) {
    return { ok: false, error: e.message }
  }

  st.pet.fullness = clamp(st.pet.fullness + given, 0, 100)
  st.pet.mode = 'eating'
  st.stomach.push({
    id,
    name: path.basename(src),
    originalPath: src,
    size: stat.size,
    fullnessGiven: given,
    storedAt: new Date().toISOString(),
    fileName
  })
  saveState(st)

  // через 2 секунды возвращаем режим ходьбы
  setTimeout(() => {
    const s = tickState(loadState())
    s.pet.mode = 'walking'
    saveState(s)
    broadcast(s)
  }, 2000)

  broadcast(st)
  return { ok: true, id, fullnessGiven: given, fullness: st.pet.fullness }
})

ipcMain.handle('return-file', (event, id) => {
  const st = tickState(loadState())
  const entry = st.stomach.find((e) => e.id === id)
  if (!entry) return { ok: false, error: 'запись не найдена в желудке' }
  const src = path.join(stomachDir(), entry.fileName)
  if (!fs.existsSync(src)) return { ok: false, error: 'файл в желудке не найден на диске' }
  const target = uniquePath(fs.existsSync(entry.originalPath) ? entry.originalPath : entry.originalPath)
  try {
    fs.renameSync(src, target)
  } catch (e) {
    return { ok: false, error: e.message }
  }
  st.pet.fullness = clamp(st.pet.fullness - entry.fullnessGiven, 0, 100)
  st.stomach = st.stomach.filter((e) => e.id !== id)
  saveState(st)
  broadcast(st)
  return { ok: true, target, fullness: st.pet.fullness }
})

ipcMain.handle('digest-file', (event, id) => {
  const st = tickState(loadState())
  const entry = st.stomach.find((e) => e.id === id)
  if (!entry) return { ok: false, error: 'запись не найдена в желудке' }
  const src = path.join(stomachDir(), entry.fileName)
  if (fs.existsSync(src)) {
    try { fs.unlinkSync(src) } catch (e) { return { ok: false, error: e.message } }
  }
  st.stomach = st.stomach.filter((e) => e.id !== id)
  saveState(st)
  broadcast(st)
  return { ok: true }
})

ipcMain.on('open-stomach', () => {
  createStomachWindow()
})

ipcMain.on('pet-interaction', (event, action) => {
  // клик из перехватчика спрайта -> главное окно питомца
  if (petWin && !petWin.isDestroyed()) {
    petWin.webContents.send('pet-interaction', action)
  }
})

ipcMain.on('set-interaction-bounds', (event, bounds) => {
  setClickWindowBounds(bounds)
})

ipcMain.on('pet-action', (event, action) => {
  if (action === 'click' || action === 'stroke') {
    const st = tickState(loadState())
    st.pet.mode = 'happy'
    saveState(st)
    broadcast(st)
    setTimeout(() => {
      const s = loadState()
      if (s.pet.mode === 'happy') {
        s.pet.mode = 'walking'
        saveState(s)
        broadcast(s)
      }
    }, 2000)
  }
})

// ---------------------------------------------------------------------------
// Жизненный цикл приложения и фоновый тикер
// ---------------------------------------------------------------------------
function startTicker() {
  setInterval(() => {
    let st = tickState(loadState())
    const critical = st.pet.critical
    if (critical && Date.now() >= critical.deadline) {
      // Game Over: "Сброс контекста" — возвращаем все непереваренные файлы и сбрасываем питомца
      const now = Date.now()
      const fb = path.join(os.homedir(), 'Downloads', 'Clawd_rescued_files')
      fs.mkdirSync(fb, { recursive: true })
      const rescued = []
      const lost = []
      for (const entry of [...(st.stomach || [])]) {
        const src = path.join(stomachDir(), entry.fileName)
        let ok = false
        if (fs.existsSync(src)) {
          try {
            const target = uniquePath(entry.originalPath)
            fs.renameSync(src, target)
            entry.returnedPath = target
            ok = true
          } catch (e) {
            try {
              fs.copyFileSync(src, path.join(fb, entry.fileName))
              entry.returnedPath = path.join(fb, entry.fileName)
              ok = true
            } catch (_) { /* swallowed */ }
          }
        }
        if (ok) rescued.push(entry); else lost.push(entry)
      }
      st.stomach = []
      st.pet = {
        ...DEFAULT_STATE.pet,
        birthTimestamp: now,
        lastTick: now,
        ageYears: 0,
        fullness: 100,
        mode: 'walking',
        accessories: [],
        flipped: false
      }
      st.meta.gameOverAt = now
      st.meta.rescued = rescued
      st.meta.lost = lost
      saveState(st)
      broadcast(st)
    } else {
      const now = Date.now()
      // автономное поведение: зевота, сон, простой между прогулками
      if (st.pet.mode === 'walking' && now >= nextModeSwitch) {
        const r = Math.random()
        if (r < 0.14) {
          st.pet.mode = 'sleeping'
          modeUntil = now + 7000 + Math.random() * 13000
        } else if (r < 0.32) {
          st.pet.mode = 'yawning'
          modeUntil = now + 2200
        } else {
          st.pet.mode = 'idle'
          modeUntil = now + 1500 + Math.random() * 3500
        }
        nextModeSwitch = modeUntil + 2500 + Math.random() * 4500
      } else if (st.pet.mode !== 'walking' && st.pet.mode !== 'eating' && st.pet.mode !== 'happy' && st.pet.mode !== 'critical' && now >= modeUntil) {
        st.pet.mode = 'walking'
      }
      saveState(st)
      broadcast(st)
    }
  }, 1000)
}

app.whenReady().then(() => {
  createPetWindow()
  createClickWindow()
  createHUDWindow()
  startTicker()
})

app.on('window-all-closed', () => {
  // Не выходим: таймеры жизни продолжают идти в фоне
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createPetWindow()
    createClickWindow()
    createHUDWindow()
  }
})
