import { createServer } from 'node:http'
import { mkdirSync, existsSync, createReadStream, writeFileSync } from 'node:fs'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { createTelegramBot } from './telegram.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const assetsDir = here
const dataDir = process.env.CHAMLUONG_DATA_DIR || join(root, 'data')
mkdirSync(join(dataDir, 'backups'), { recursive: true })
const db = new DatabaseSync(join(dataDir, 'chamluong.sqlite'))
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')

db.exec(`
  CREATE TABLE IF NOT EXISTS migrations (id INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, csrf_token TEXT NOT NULL, expires_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS shifts (id TEXT PRIMARY KEY, data TEXT NOT NULL, date TEXT NOT NULL, start TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS templates (id TEXT PRIMARY KEY, data TEXT NOT NULL, start TEXT NOT NULL, name TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS telegram_chats (chat_id TEXT PRIMARY KEY, title TEXT NOT NULL, username TEXT, registered_at INTEGER NOT NULL);
  INSERT OR IGNORE INTO migrations(id, applied_at) VALUES (1, datetime('now'));
`)

const initialUser = process.env.CHAMLUONG_USERNAME || 'admin'
const initialPassword = process.env.CHAMLUONG_PASSWORD || 'chamluong'
if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(initialPassword, salt, 64).toString('hex')
  db.prepare('INSERT INTO users(username, password_hash, created_at) VALUES (?, ?, ?)').run(initialUser, `${salt}:${hash}`, Date.now())
  console.log(`Created local account: ${initialUser}`)
}
if (!db.prepare('SELECT 1 FROM migrations WHERE id=2').get()) {
  if (!db.prepare('SELECT 1 FROM templates LIMIT 1').get()) {
    const defaults = [
      ['tpl-morning', 'Ca sáng', 'morning', '06:00', '12:00'],
      ['tpl-afternoon', 'Ca chiều', 'afternoon', '13:00', '18:00'],
      ['tpl-evening', 'Ca tối', 'evening', '18:00', '22:00'],
      ['tpl-night', 'Ca đêm', 'night', '22:00', '06:00'],
      ['tpl-office', 'Hành chính', 'office', '08:00', '17:00'],
    ]
    for (const [id, name, type, start, end] of defaults) {
      const data = { id, name, type, start, end }
      db.prepare('INSERT INTO templates(id,data,start,name) VALUES(?,?,?,?)').run(id, JSON.stringify(data), start, name)
    }
  }
  db.prepare("INSERT INTO migrations(id, applied_at) VALUES (2, datetime('now'))").run()
}
if (!db.prepare('SELECT 1 FROM migrations WHERE id=3').get()) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS telegram_chats (chat_id TEXT PRIMARY KEY, title TEXT NOT NULL, username TEXT, registered_at INTEGER NOT NULL);
  `)
  db.prepare("INSERT INTO migrations(id, applied_at) VALUES (3, datetime('now'))").run()
}

const telegramEnvToken = (process.env.CHAMLUONG_TELEGRAM_TOKEN || '').trim()
if (telegramEnvToken && !db.prepare("SELECT 1 FROM settings WHERE key='telegram'").get()) {
  db.prepare("INSERT INTO settings(key,data) VALUES('telegram',?)").run(JSON.stringify({
    botToken: telegramEnvToken,
    enabled: true,
    notifyTime: process.env.CHAMLUONG_TELEGRAM_TIME || '23:59',
  }))
}

const json = (res, status, value) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(value))
}
const parseCookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map(v => { const i = v.indexOf('='); return [v.slice(0, i).trim(), decodeURIComponent(v.slice(i + 1))] }))
const readJson = async req => {
  let body = ''
  for await (const chunk of req) { body += chunk; if (body.length > 5_000_000) throw new Error('Dữ liệu quá lớn') }
  try { return body ? JSON.parse(body) : {} } catch { throw new Error('JSON không hợp lệ') }
}
const sessionFor = req => {
  const id = parseCookies(req).chamluong_session
  if (!id) return null
  const session = db.prepare('SELECT s.id, s.csrf_token, s.expires_at, u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=?').get(id)
  if (!session || session.expires_at < Date.now()) { if (session) db.prepare('DELETE FROM sessions WHERE id=?').run(id); return null }
  return session
}
const requireAuth = (req, res, csrf = false) => {
  const session = sessionFor(req)
  if (!session) { json(res, 401, { error: 'Bạn cần đăng nhập.' }); return null }
  if (csrf && req.headers['x-csrf-token'] !== session.csrf_token) { json(res, 403, { error: 'Yêu cầu không hợp lệ (CSRF).' }); return null }
  return session
}
const rows = (table, order) => db.prepare(`SELECT data FROM ${table} ORDER BY ${order}`).all().map(row => JSON.parse(row.data))
const escapeId = value => typeof value === 'string' && value.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(value)
const upsert = (table, data, extra) => db.prepare(`INSERT INTO ${table}(id, data, ${extra.map(x => x[0]).join(', ')}) VALUES (?, ?, ${extra.map(() => '?').join(', ')}) ON CONFLICT(id) DO UPDATE SET data=excluded.data, ${extra.map(x => `${x[0]}=excluded.${x[0]}`).join(', ')}`).run(data.id, JSON.stringify(data), ...extra.map(x => x[1]))

const telegram = createTelegramBot({ db, log: console.log })

const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' }
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
    const path = url.pathname
    if (path === '/api/auth/status' && req.method === 'GET') { const s = sessionFor(req); return json(res, 200, { authenticated: !!s, username: s?.username, csrfToken: s?.csrf_token }) }
    if (path === '/api/auth/login' && req.method === 'POST') {
      const { username, password, remember } = await readJson(req)
      const user = typeof username === 'string' ? db.prepare('SELECT * FROM users WHERE username=?').get(username) : null
      const [salt, stored] = (user?.password_hash || ':').split(':')
      const candidate = scryptSync(typeof password === 'string' ? password : '', salt || 'x', 64).toString('hex')
      if (!user || !stored || !timingSafeEqual(Buffer.from(candidate), Buffer.from(stored))) return json(res, 401, { error: 'Tên đăng nhập hoặc mật khẩu không đúng.' })
      const id = randomBytes(32).toString('base64url'), csrfToken = randomBytes(24).toString('base64url')
      const remembered = remember !== false, lifetimeSeconds = remembered ? 315360000 : 86400
      db.prepare('INSERT INTO sessions(id,user_id,csrf_token,expires_at) VALUES(?,?,?,?)').run(id, user.id, csrfToken, Date.now() + lifetimeSeconds * 1000)
      res.setHeader('Set-Cookie', `chamluong_session=${id}; HttpOnly; SameSite=Strict; Path=/; ${remembered ? `Max-Age=${lifetimeSeconds}` : ''}`)
      return json(res, 200, { username: user.username, csrfToken })
    }
    if (path === '/api/auth/password' && req.method === 'PUT') {
      const session = requireAuth(req, res, true); if (!session) return
      const { currentPassword, newPassword } = await readJson(req)
      if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 200) return json(res, 400, { error: 'Mật khẩu mới cần từ 8 đến 200 ký tự.' })
      const user = db.prepare('SELECT * FROM users WHERE username=?').get(session.username)
      const [salt, stored] = user.password_hash.split(':')
      const candidate = scryptSync(typeof currentPassword === 'string' ? currentPassword : '', salt, 64).toString('hex')
      if (!timingSafeEqual(Buffer.from(candidate), Buffer.from(stored))) return json(res, 401, { error: 'Mật khẩu hiện tại không đúng.' })
      const nextSalt = randomBytes(16).toString('hex'), nextHash = scryptSync(newPassword, nextSalt, 64).toString('hex')
      db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(`${nextSalt}:${nextHash}`, user.id)
      return json(res, 200, { ok: true })
    }
    if (path === '/api/auth/logout' && req.method === 'POST') { const s = requireAuth(req, res, true); if (!s) return; db.prepare('DELETE FROM sessions WHERE id=?').run(s.id); res.setHeader('Set-Cookie', 'chamluong_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); return json(res, 200, { ok: true }) }
    if (!path.startsWith('/api/')) return serveFile(path, res)
    const session = requireAuth(req, res, req.method !== 'GET'); if (!session) return
    if (path === '/api/telegram' && req.method === 'GET') return json(res, 200, telegram.status())
    if (path === '/api/telegram' && req.method === 'PUT') { const data = await readJson(req); return json(res, 200, await telegram.updateSettings(data)) }
    if (path === '/api/telegram' && req.method === 'DELETE') { return json(res, 200, await telegram.clear()) }
    if (path === '/api/telegram/code' && req.method === 'POST') return json(res, 200, telegram.regenerateCode())
    if (path === '/api/telegram/test' && req.method === 'POST') { const { chatId } = await readJson(req); return json(res, 200, await telegram.sendTest(chatId)) }
    if (path === '/api/telegram/send' && req.method === 'POST') { const { kind, month, chatId } = await readJson(req); return json(res, 200, await telegram.sendNow(kind, month, chatId)) }
    if (path.startsWith('/api/telegram/chats/') && req.method === 'DELETE') { const chatId = decodeURIComponent(path.slice('/api/telegram/chats/'.length)); if (!chatId) return json(res, 400, { error: 'Chat ID không hợp lệ.' }); return json(res, 200, telegram.removeChat(chatId)) }
    if (path === '/api/data' && req.method === 'GET') return json(res, 200, { shifts: rows('shifts', 'date, start'), templates: rows('templates', 'start, name'), settings: JSON.parse(db.prepare("SELECT data FROM settings WHERE key='main'").get()?.data || 'null') })
    if (path === '/api/shifts' && req.method === 'POST') { const data = await readJson(req); if (!escapeId(data.id)) return json(res, 400, { error: 'Ca làm không hợp lệ.' }); upsert('shifts', data, [['date', data.date], ['start', data.start]]); return json(res, 200, { ok: true }) }
    if (path.startsWith('/api/shifts/') && req.method === 'DELETE') { const id = decodeURIComponent(path.slice(12)); if (!escapeId(id)) return json(res, 400, { error: 'ID không hợp lệ.' }); db.prepare('DELETE FROM shifts WHERE id=?').run(id); return json(res, 200, { ok: true }) }
    if (path === '/api/shifts/batch' && req.method === 'POST') { const { shifts = [], deleteIds = [] } = await readJson(req); if (!Array.isArray(shifts) || !Array.isArray(deleteIds)) return json(res, 400, { error: 'Dữ liệu không hợp lệ.' }); db.exec('BEGIN'); try { for (const id of deleteIds) { if (!escapeId(id)) throw new Error('ID không hợp lệ.'); db.prepare('DELETE FROM shifts WHERE id=?').run(id) } for (const data of shifts) { if (!escapeId(data.id)) throw new Error('Ca làm không hợp lệ.'); upsert('shifts', data, [['date', data.date], ['start', data.start]]) } db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e } return json(res, 200, { ok: true }) }
    if (path === '/api/shifts' && req.method === 'DELETE') { db.exec('DELETE FROM shifts'); return json(res, 200, { ok: true }) }
    if (path === '/api/templates' && req.method === 'POST') { const data = await readJson(req); if (!escapeId(data.id)) return json(res, 400, { error: 'Mẫu ca không hợp lệ.' }); upsert('templates', data, [['start', data.start], ['name', data.name]]); return json(res, 200, { ok: true }) }
    if (path.startsWith('/api/templates/') && req.method === 'DELETE') { const id = decodeURIComponent(path.slice(15)); if (!escapeId(id)) return json(res, 400, { error: 'ID không hợp lệ.' }); db.prepare('DELETE FROM templates WHERE id=?').run(id); return json(res, 200, { ok: true }) }
    if (path === '/api/settings' && req.method === 'PUT') { const data = await readJson(req); db.prepare("INSERT INTO settings(key,data) VALUES('main',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data").run(JSON.stringify(data)); return json(res, 200, { ok: true }) }
    if (path === '/api/restore' && req.method === 'POST') { const { shifts, settings, templates } = await readJson(req); if (!Array.isArray(shifts) || !settings || (templates != null && !Array.isArray(templates))) return json(res, 400, { error: 'Bản sao lưu không hợp lệ.' }); db.exec('BEGIN'); try { db.exec('DELETE FROM shifts;'); if (templates != null) db.exec('DELETE FROM templates;'); for (const data of shifts) { if (!escapeId(data.id)) throw new Error('Ca làm không hợp lệ.'); upsert('shifts', data, [['date', data.date], ['start', data.start]]) } if (templates) for (const data of templates) { if (!escapeId(data.id)) throw new Error('Mẫu ca không hợp lệ.'); upsert('templates', data, [['start', data.start], ['name', data.name]]) } db.prepare("INSERT INTO settings(key,data) VALUES('main',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data").run(JSON.stringify(settings)); db.exec('COMMIT') } catch(e) { db.exec('ROLLBACK'); throw e } return json(res, 200, { ok: true }) }
    if (path === '/api/backup' && req.method === 'GET') {
      const backup = { app: 'chamcong', version: 2, exportedAt: new Date().toISOString(), settings: JSON.parse(db.prepare("SELECT data FROM settings WHERE key='main'").get()?.data || '{}'), shifts: rows('shifts', 'date, start'), templates: rows('templates', 'start, name') }
      writeFileSync(join(dataDir, 'backups', `chamcong-${backup.exportedAt.replace(/[:.]/g, '-')}.json`), JSON.stringify(backup, null, 2), { mode: 0o600 })
      return json(res, 200, backup)
    }
    return json(res, 404, { error: 'Không tìm thấy API.' })
  } catch (error) { console.error(error); return json(res, 400, { error: error instanceof Error ? error.message : 'Lỗi máy chủ.' }) }
})
function serveFile(path, res) {
  const requested = path === '/' ? '/index.html' : path
  const file = normalize(join(assetsDir, requested))
  if (!file.startsWith(assetsDir) || !existsSync(file)) {
    const index = join(assetsDir, 'index.html')
    if (!existsSync(index)) return json(res, 500, { error: 'Không tìm thấy giao diện đã build.' })
    res.writeHead(200, { 'Content-Type': mime['.html'], 'Cache-Control': 'no-cache' }); return createReadStream(index).pipe(res)
  }
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': requested.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' })
  createReadStream(file).pipe(res)
}
const port = Number(process.env.PORT || 3000)
server.listen(port, '127.0.0.1', () => console.log(`Chấm công is running at http://localhost:${port}`))
void telegram.start()
