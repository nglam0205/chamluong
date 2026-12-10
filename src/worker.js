import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { createTelegramBot } from '../server/telegram.mjs'

// Chỉ dùng để tránh chạy ensureInitialUser trên mọi request trong cùng isolate.
let initialized = false

const q = (env, sql, ...params) => env.DB.prepare(sql).bind(...params)
const all = async (env, sql, ...p) => (await q(env, sql, ...p).all()).results
const one = (env, sql, ...p) => q(env, sql, ...p).first()
const run = (env, sql, ...p) => q(env, sql, ...p).run()

function jsonResponse(status, value, setCookie) {
  const headers = new Headers()
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  if (setCookie) {
    for (const cookie of Array.isArray(setCookie) ? setCookie : [setCookie]) {
      headers.append('Set-Cookie', cookie)
    }
  }
  return new Response(JSON.stringify(value), { status, headers })
}

const parseCookies = (request) =>
  Object.fromEntries(
    (request.headers.get('cookie') || '')
      .split(';')
      .filter(Boolean)
      .map((value) => {
        const index = value.indexOf('=')
        if (index < 0) return [value.trim(), '']
        try {
          return [value.slice(0, index).trim(), decodeURIComponent(value.slice(index + 1))]
        } catch {
          return [value.slice(0, index).trim(), value.slice(index + 1)]
        }
      }),
  )

async function readJson(request) {
  const body = await request.text()
  if (body.length > 5_000_000) throw new Error('Dữ liệu quá lớn')
  try {
    return body ? JSON.parse(body) : {}
  } catch {
    throw new Error('JSON không hợp lệ')
  }
}

async function sessionFor(env, request) {
  const id = parseCookies(request).chamluong_session
  if (!id) return null
  const session = await one(
    env,
    'SELECT s.id, s.csrf_token, s.expires_at, u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=?',
    id,
  )
  if (!session || session.expires_at < Date.now()) {
    if (session) await run(env, 'DELETE FROM sessions WHERE id=?', id)
    return null
  }
  return session
}

async function requireAuth(env, request, csrf = false) {
  const session = await sessionFor(env, request)
  if (!session) return { response: jsonResponse(401, { error: 'Bạn cần đăng nhập.' }) }
  if (csrf && request.headers.get('x-csrf-token') !== session.csrf_token) {
    return { response: jsonResponse(403, { error: 'Yêu cầu không hợp lệ (CSRF).' }) }
  }
  return { session }
}

const rows = async (env, table, order) =>
  (await all(env, `SELECT data FROM ${table} ORDER BY ${order}`)).map((row) => JSON.parse(row.data))

const escapeId = (value) =>
  typeof value === 'string' && value.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(value)

function upsertStatement(env, table, data, extra) {
  const columns = extra.map((item) => item[0])
  return q(
    env,
    `INSERT INTO ${table}(id, data, ${columns.join(', ')}) VALUES (?, ?, ${columns
      .map(() => '?')
      .join(', ')}) ON CONFLICT(id) DO UPDATE SET data=excluded.data, ${columns
      .map((column) => `${column}=excluded.${column}`)
      .join(', ')}`,
    data.id,
    JSON.stringify(data),
    ...extra.map((item) => item[1]),
  )
}

/**
 * Tạo tài khoản admin đầu tiên và seed cấu hình Telegram từ biến môi trường.
 * Chạy lazy trong fetch (không chạy top-level) vì Workers không có I/O đồng bộ.
 */
async function ensureInitialUser(env) {
  if (initialized) return

  const existing = await one(env, 'SELECT 1 AS ok FROM users LIMIT 1')
  if (!existing) {
    const username = (env.CHAMLUONG_USERNAME || 'admin').trim() || 'admin'
    const password = env.CHAMLUONG_PASSWORD || 'chamluong'
    const salt = randomBytes(16).toString('hex')
    const hash = scryptSync(password, salt, 64).toString('hex')
    await run(
      env,
      'INSERT INTO users(username, password_hash, created_at) VALUES (?, ?, ?) ON CONFLICT(username) DO NOTHING',
      username,
      `${salt}:${hash}`,
      Date.now(),
    )
    console.log(`Created initial account: ${username}`)
  }

  const envToken = (env.CHAMLUONG_TELEGRAM_TOKEN || '').trim()
  if (envToken) {
    const row = await one(env, "SELECT data FROM settings WHERE key='telegram'")
    let config = {}
    if (row) {
      try {
        config = JSON.parse(row.data)
      } catch {
        config = {}
      }
    }
    if (!config.botToken) {
      const next = {
        ...config,
        botToken: envToken,
        enabled: config.enabled !== false,
        notifyTime: config.notifyTime || env.CHAMLUONG_TELEGRAM_TIME || '23:59',
      }
      await run(
        env,
        "INSERT INTO settings(key,data) VALUES('telegram',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data",
        JSON.stringify(next),
      )
    }
  }

  initialized = true
}

async function handleApi(request, env, url, ctx) {
  const path = url.pathname
  const method = request.method
  const telegram = createTelegramBot({ env, log: (...args) => console.log(...args) })

  // Telegram gọi webhook mà không có cookie/CSRF của ứng dụng.
  if (path.startsWith('/api/telegram/webhook/') && method === 'POST') {
    const secret = decodeURIComponent(path.slice('/api/telegram/webhook/'.length))
    if (!(await telegram.verifyWebhookSecret(secret))) {
      return jsonResponse(403, { error: 'Webhook không hợp lệ.' })
    }
    let update
    try {
      update = await request.json()
    } catch {
      return jsonResponse(400, { error: 'JSON không hợp lệ' })
    }
    ctx.waitUntil(
      telegram
        .handleUpdate(update)
        .catch((error) => console.error('Telegram webhook:', error)),
    )
    return new Response('ok', { status: 200 })
  }

  if (path === '/api/auth/status' && method === 'GET') {
    const session = await sessionFor(env, request)
    return jsonResponse(200, {
      authenticated: !!session,
      username: session?.username,
      csrfToken: session?.csrf_token,
    })
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const { username, password, remember } = await readJson(request)
    const user =
      typeof username === 'string'
        ? await one(env, 'SELECT * FROM users WHERE username=?', username)
        : null
    const [salt, stored] = String(user?.password_hash || ':').split(':')
    const candidate = scryptSync(
      typeof password === 'string' ? password : '',
      salt || 'x',
      64,
    ).toString('hex')
    if (
      !user ||
      !stored ||
      candidate.length !== stored.length ||
      !timingSafeEqual(Buffer.from(candidate), Buffer.from(stored))
    ) {
      return jsonResponse(401, { error: 'Tên đăng nhập hoặc mật khẩu không đúng.' })
    }
    const id = randomBytes(32).toString('base64url')
    const csrfToken = randomBytes(24).toString('base64url')
    const remembered = remember !== false
    const lifetimeSeconds = remembered ? 315360000 : 86400
    await run(
      env,
      'INSERT INTO sessions(id,user_id,csrf_token,expires_at) VALUES(?,?,?,?)',
      id,
      user.id,
      csrfToken,
      Date.now() + lifetimeSeconds * 1000,
    )
    let cookie = `chamluong_session=${id}; HttpOnly; SameSite=Strict; Path=/`
    if (remembered) cookie += `; Max-Age=${lifetimeSeconds}`
    return jsonResponse(200, { username: user.username, csrfToken }, cookie)
  }

  if (path === '/api/auth/password' && method === 'PUT') {
    const auth = await requireAuth(env, request, true)
    if (!auth.session) return auth.response
    const { currentPassword, newPassword } = await readJson(request)
    if (
      typeof newPassword !== 'string' ||
      newPassword.length < 8 ||
      newPassword.length > 200
    ) {
      return jsonResponse(400, { error: 'Mật khẩu mới cần từ 8 đến 200 ký tự.' })
    }
    const user = await one(env, 'SELECT * FROM users WHERE username=?', auth.session.username)
    if (!user) return jsonResponse(401, { error: 'Bạn cần đăng nhập.' })
    const [salt, stored] = String(user.password_hash || ':').split(':')
    const candidate = scryptSync(
      typeof currentPassword === 'string' ? currentPassword : '',
      salt || 'x',
      64,
    ).toString('hex')
    if (
      !stored ||
      candidate.length !== stored.length ||
      !timingSafeEqual(Buffer.from(candidate), Buffer.from(stored))
    ) {
      return jsonResponse(401, { error: 'Mật khẩu hiện tại không đúng.' })
    }
    const nextSalt = randomBytes(16).toString('hex')
    const nextHash = scryptSync(newPassword, nextSalt, 64).toString('hex')
    await run(
      env,
      'UPDATE users SET password_hash=? WHERE id=?',
      `${nextSalt}:${nextHash}`,
      user.id,
    )
    return jsonResponse(200, { ok: true })
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const auth = await requireAuth(env, request, true)
    if (!auth.session) return auth.response
    await run(env, 'DELETE FROM sessions WHERE id=?', auth.session.id)
    return jsonResponse(200, { ok: true }, 'chamluong_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
  }

  const auth = await requireAuth(env, request, method !== 'GET')
  if (!auth.session) return auth.response

  if (path === '/api/telegram' && method === 'GET') {
    return jsonResponse(200, await telegram.status())
  }
  if (path === '/api/telegram' && method === 'PUT') {
    const data = await readJson(request)
    return jsonResponse(200, await telegram.updateSettings(data, { origin: url.origin }))
  }
  if (path === '/api/telegram' && method === 'DELETE') {
    return jsonResponse(200, await telegram.clear())
  }
  if (path === '/api/telegram/code' && method === 'POST') {
    return jsonResponse(200, await telegram.regenerateCode())
  }
  if (path === '/api/telegram/test' && method === 'POST') {
    const { chatId } = await readJson(request)
    return jsonResponse(200, await telegram.sendTest(chatId))
  }
  if (path === '/api/telegram/send' && method === 'POST') {
    const { kind, month, chatId } = await readJson(request)
    return jsonResponse(200, await telegram.sendNow(kind, month, chatId))
  }
  if (path.startsWith('/api/telegram/chats/') && method === 'DELETE') {
    const chatId = decodeURIComponent(path.slice('/api/telegram/chats/'.length))
    if (!chatId) return jsonResponse(400, { error: 'Chat ID không hợp lệ.' })
    return jsonResponse(200, await telegram.removeChat(chatId))
  }

  if (path === '/api/data' && method === 'GET') {
    const settings = await one(env, "SELECT data FROM settings WHERE key='main'")
    return jsonResponse(200, {
      shifts: await rows(env, 'shifts', 'date, start'),
      templates: await rows(env, 'templates', 'start, name'),
      settings: JSON.parse(settings?.data || 'null'),
    })
  }

  if (path === '/api/shifts' && method === 'POST') {
    const data = await readJson(request)
    if (!escapeId(data.id)) return jsonResponse(400, { error: 'Ca làm không hợp lệ.' })
    await upsertStatement(env, 'shifts', data, [
      ['date', data.date],
      ['start', data.start],
    ]).run()
    return jsonResponse(200, { ok: true })
  }

  if (path.startsWith('/api/shifts/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/shifts/'.length))
    if (!escapeId(id)) return jsonResponse(400, { error: 'ID không hợp lệ.' })
    await run(env, 'DELETE FROM shifts WHERE id=?', id)
    return jsonResponse(200, { ok: true })
  }

  if (path === '/api/shifts/batch' && method === 'POST') {
    const { shifts = [], deleteIds = [] } = await readJson(request)
    if (!Array.isArray(shifts) || !Array.isArray(deleteIds)) {
      return jsonResponse(400, { error: 'Dữ liệu không hợp lệ.' })
    }
    const statements = []
    for (const id of deleteIds) {
      if (!escapeId(id)) return jsonResponse(400, { error: 'ID không hợp lệ.' })
      statements.push(q(env, 'DELETE FROM shifts WHERE id=?', id))
    }
    for (const data of shifts) {
      if (!escapeId(data?.id)) return jsonResponse(400, { error: 'Ca làm không hợp lệ.' })
      statements.push(
        upsertStatement(env, 'shifts', data, [
          ['date', data.date],
          ['start', data.start],
        ]),
      )
    }
    if (statements.length) await env.DB.batch(statements)
    return jsonResponse(200, { ok: true })
  }

  if (path === '/api/shifts' && method === 'DELETE') {
    await run(env, 'DELETE FROM shifts')
    return jsonResponse(200, { ok: true })
  }

  if (path === '/api/templates' && method === 'POST') {
    const data = await readJson(request)
    if (!escapeId(data.id)) return jsonResponse(400, { error: 'Mẫu ca không hợp lệ.' })
    await upsertStatement(env, 'templates', data, [
      ['start', data.start],
      ['name', data.name],
    ]).run()
    return jsonResponse(200, { ok: true })
  }

  if (path.startsWith('/api/templates/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/templates/'.length))
    if (!escapeId(id)) return jsonResponse(400, { error: 'ID không hợp lệ.' })
    await run(env, 'DELETE FROM templates WHERE id=?', id)
    return jsonResponse(200, { ok: true })
  }

  if (path === '/api/settings' && method === 'PUT') {
    const data = await readJson(request)
    await run(
      env,
      "INSERT INTO settings(key,data) VALUES('main',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data",
      JSON.stringify(data),
    )
    return jsonResponse(200, { ok: true })
  }

  if (path === '/api/restore' && method === 'POST') {
    const { shifts, settings, templates } = await readJson(request)
    if (!Array.isArray(shifts) || !settings || (templates != null && !Array.isArray(templates))) {
      return jsonResponse(400, { error: 'Bản sao lưu không hợp lệ.' })
    }
    const statements = [q(env, 'DELETE FROM shifts')]
    if (templates != null) statements.push(q(env, 'DELETE FROM templates'))
    for (const data of shifts) {
      if (!escapeId(data?.id)) return jsonResponse(400, { error: 'Ca làm không hợp lệ.' })
      statements.push(
        upsertStatement(env, 'shifts', data, [
          ['date', data.date],
          ['start', data.start],
        ]),
      )
    }
    if (templates) {
      for (const data of templates) {
        if (!escapeId(data?.id)) return jsonResponse(400, { error: 'Mẫu ca không hợp lệ.' })
        statements.push(
          upsertStatement(env, 'templates', data, [
            ['start', data.start],
            ['name', data.name],
          ]),
        )
      }
    }
    statements.push(
      q(
        env,
        "INSERT INTO settings(key,data) VALUES('main',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data",
        JSON.stringify(settings),
      ),
    )
    await env.DB.batch(statements)
    return jsonResponse(200, { ok: true })
  }

  if (path === '/api/backup' && method === 'GET') {
    const settingsRow = await one(env, "SELECT data FROM settings WHERE key='main'")
    const backup = {
      app: 'chamcong',
      version: 2,
      exportedAt: new Date().toISOString(),
      settings: JSON.parse(settingsRow?.data || '{}'),
      shifts: await rows(env, 'shifts', 'date, start'),
      templates: await rows(env, 'templates', 'start, name'),
    }
    // Workers không có filesystem: trả JSON để client tự tải xuống.
    return jsonResponse(200, backup)
  }

  return jsonResponse(404, { error: 'Không tìm thấy API.' })
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    try {
      if (!url.pathname.startsWith('/api/')) {
        if (!env.ASSETS) {
          return new Response('Không tìm thấy giao diện đã build.', { status: 404 })
        }
        return env.ASSETS.fetch(request)
      }
      await ensureInitialUser(env)
      return await handleApi(request, env, url, ctx)
    } catch (error) {
      console.error(error)
      return jsonResponse(400, {
        error: error instanceof Error ? error.message : 'Lỗi máy chủ.',
      })
    }
  },

  async scheduled(event, env, ctx) {
    const telegram = createTelegramBot({ env, log: (...args) => console.log(...args) })
    ctx.waitUntil(
      telegram
        .runDailyReminder()
        .catch((error) => console.error('Telegram cron:', error)),
    )
  },
}
