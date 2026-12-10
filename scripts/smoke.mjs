/**
 * Smoke test end-to-end cho Worker + D1.
 *
 * Yêu cầu: `npm run dev:worker` đang chạy (mặc định http://127.0.0.1:8787)
 * và migrations đã được apply local.
 *
 * Có thể đổi tài khoản bằng biến môi trường:
 *   SMOKE_BASE_URL, SMOKE_USERNAME, SMOKE_PASSWORD
 */
import assert from 'node:assert/strict'

const BASE = (process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '')
const USERNAME = process.env.SMOKE_USERNAME || 'admin'
const PASSWORD = process.env.SMOKE_PASSWORD || 'chamluong'
const TEMP_PASSWORD = `${PASSWORD}-smoke-tmp`

const state = { cookie: '', csrf: '' }
let passed = 0

function step(name) {
  passed += 1
  console.log(`✔ ${String(passed).padStart(2, '0')}. ${name}`)
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers)
  if (options.body !== undefined) headers.set('Content-Type', 'application/json')
  if (state.csrf && (options.method || 'GET') !== 'GET') {
    headers.set('X-CSRF-Token', state.csrf)
  }
  if (state.cookie) headers.set('Cookie', state.cookie)

  const response = await fetch(`${BASE}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    redirect: 'manual',
  })

  const setCookies =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : (response.headers.get('set-cookie') || '').split(/,(?=[^;]+=)/).filter(Boolean)
  for (const raw of setCookies) {
    const pair = raw.split(';')[0]
    const index = pair.indexOf('=')
    if (index < 0) continue
    const name = pair.slice(0, index).trim()
    const value = pair.slice(index + 1)
    if (name === 'chamluong_session') {
      state.cookie = value ? `chamluong_session=${value}` : ''
    }
  }

  const text = await response.text()
  let data = text
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    // Giữ nguyên text cho HTML.
  }
  return { status: response.status, headers: response.headers, text, data }
}

function ok(result, label) {
  assert.equal(
    result.status,
    200,
    `${label}: HTTP ${result.status} — ${String(result.text).slice(0, 300)}`,
  )
  return result.data
}

function todayVN() {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000)
  return now.toISOString().slice(0, 10)
}

function makeShift(id, end) {
  return {
    id,
    date: todayVN(),
    name: 'Smoke test',
    type: 'office',
    start: '08:00',
    end,
    note: 'created by scripts/smoke.mjs',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

async function login() {
  const data = ok(
    await request('/api/auth/login', {
      method: 'POST',
      body: { username: USERNAME, password: PASSWORD, remember: false },
    }),
    'login',
  )
  assert.ok(data.csrfToken, 'login phải trả csrfToken')
  state.csrf = data.csrfToken
  return data
}

async function logout() {
  ok(await request('/api/auth/logout', { method: 'POST', body: {} }), 'logout')
  state.csrf = ''
}

async function getData() {
  return ok(await request('/api/data'), 'GET /api/data')
}

async function main() {
  console.log(`Smoke test → ${BASE}`)

  // 1. Trang tĩnh
  const home = await request('/')
  assert.equal(home.status, 200, `GET /: HTTP ${home.status}`)
  assert.match(home.text, /id="root"/, 'GET / phải trả index.html')
  step('GET / trả index.html')

  const spa = await request('/dashboard/smoke-route')
  assert.equal(spa.status, 200, `SPA fallback: HTTP ${spa.status}`)
  assert.match(spa.text, /id="root"/, 'Route SPA phải fallback về index.html')
  step('SPA fallback hoạt động')

  // 2. Auth
  const before = ok(await request('/api/auth/status'), 'auth status')
  assert.equal(before.authenticated, false)
  step('GET /api/auth/status (chưa đăng nhập)')

  await login()
  step('POST /api/auth/login')

  const after = ok(await request('/api/auth/status'), 'auth status sau login')
  assert.equal(after.authenticated, true)
  assert.equal(after.username, USERNAME)
  step('Session + CSRF hoạt động')

  const baseline = await getData()
  const backup = ok(await request('/api/backup'), 'backup')
  assert.equal(backup.app, 'chamcong')
  assert.equal(backup.version, 2)
  assert.ok(Array.isArray(backup.shifts) && Array.isArray(backup.templates))
  step('GET /api/backup trả JSON (không ghi đĩa)')

  const stamp = Date.now()
  const shiftA = `smoke-${stamp}-a`
  const shiftB = `smoke-${stamp}-b`

  // 3. CRUD shift
  ok(
    await request('/api/shifts', {
      method: 'POST',
      body: makeShift(shiftA, '12:00'),
    }),
    'POST /api/shifts',
  )
  let data = await getData()
  let found = data.shifts.find((item) => item.id === shiftA)
  assert.ok(found, 'Shift vừa tạo phải có trong /api/data')
  assert.equal(found.end, '12:00')
  step('POST /api/shifts tạo ca')

  ok(
    await request('/api/shifts', {
      method: 'POST',
      body: { ...makeShift(shiftA, '13:00'), updatedAt: Date.now() },
    }),
    'POST /api/shifts (update)',
  )
  data = await getData()
  found = data.shifts.find((item) => item.id === shiftA)
  assert.equal(found.end, '13:00', 'Shift phải được cập nhật')
  step('POST /api/shifts cập nhật ca')

  ok(
    await request('/api/shifts/batch', {
      method: 'POST',
      body: {
        shifts: [makeShift(shiftB, '17:00'), { ...makeShift(shiftA, '14:00'), updatedAt: Date.now() }],
        deleteIds: [],
      },
    }),
    'POST /api/shifts/batch',
  )
  data = await getData()
  assert.ok(data.shifts.find((item) => item.id === shiftA)?.end === '14:00')
  assert.ok(data.shifts.find((item) => item.id === shiftB))
  step('POST /api/shifts/batch thêm + sửa')

  ok(
    await request('/api/shifts/batch', {
      method: 'POST',
      body: { shifts: [], deleteIds: [shiftA, shiftB] },
    }),
    'POST /api/shifts/batch (delete)',
  )
  data = await getData()
  assert.ok(!data.shifts.find((item) => item.id === shiftA))
  assert.ok(!data.shifts.find((item) => item.id === shiftB))
  step('POST /api/shifts/batch xoá')

  ok(
    await request('/api/shifts', { method: 'POST', body: makeShift(shiftA, '12:00') }),
    'POST /api/shifts lại',
  )
  ok(await request(`/api/shifts/${encodeURIComponent(shiftA)}`, { method: 'DELETE', body: {} }), 'DELETE /api/shifts/:id')
  data = await getData()
  assert.ok(!data.shifts.find((item) => item.id === shiftA))
  step('DELETE /api/shifts/:id')

  // 4. Templates
  const templateId = `smoke-tpl-${stamp}`
  const template = {
    id: templateId,
    name: 'Smoke template',
    type: 'custom',
    start: '09:00',
    end: '10:00',
  }
  ok(await request('/api/templates', { method: 'POST', body: template }), 'POST /api/templates')
  data = await getData()
  assert.ok(data.templates.find((item) => item.id === templateId))
  ok(
    await request(`/api/templates/${encodeURIComponent(templateId)}`, { method: 'DELETE', body: {} }),
    'DELETE /api/templates/:id',
  )
  data = await getData()
  assert.ok(!data.templates.find((item) => item.id === templateId))
  step('POST/DELETE /api/templates')

  // 5. Settings
  const baselineSettings = baseline.settings || {}
  ok(
    await request('/api/settings', {
      method: 'PUT',
      body: { ...baselineSettings, smokeMarker: stamp },
    }),
    'PUT /api/settings',
  )
  data = await getData()
  assert.equal(data.settings.smokeMarker, stamp)
  step('PUT /api/settings')

  // 6. Restore
  ok(
    await request('/api/restore', {
      method: 'POST',
      body: {
        shifts: backup.shifts,
        settings: baselineSettings,
        templates: backup.templates,
      },
    }),
    'POST /api/restore',
  )
  data = await getData()
  assert.equal(data.shifts.length, backup.shifts.length, 'Restore phải khôi phục số ca')
  assert.equal(data.templates.length, backup.templates.length, 'Restore phải khôi phục số mẫu ca')
  assert.equal(JSON.stringify(data.settings || {}), JSON.stringify(baselineSettings))
  step('POST /api/restore')

  // 7. Đổi mật khẩu (đổi rồi đổi lại để test chạy lặp lại được)
  ok(
    await request('/api/auth/password', {
      method: 'PUT',
      body: { currentPassword: PASSWORD, newPassword: TEMP_PASSWORD },
    }),
    'PUT /api/auth/password',
  )
  await logout()
  state.cookie = ''
  state.csrf = ''
  const relogin = ok(
    await request('/api/auth/login', {
      method: 'POST',
      body: { username: USERNAME, password: TEMP_PASSWORD, remember: false },
    }),
    'login bằng mật khẩu mới',
  )
  state.csrf = relogin.csrfToken
  ok(
    await request('/api/auth/password', {
      method: 'PUT',
      body: { currentPassword: TEMP_PASSWORD, newPassword: PASSWORD },
    }),
    'đổi mật khẩu về ban đầu',
  )
  step('PUT /api/auth/password (đổi và khôi phục)')

  // 8. Telegram status (không gửi tin thật)
  const telegram = ok(await request('/api/telegram'), 'GET /api/telegram')
  assert.equal(typeof telegram.configured, 'boolean')
  assert.equal(typeof telegram.notifyTime, 'string')
  assert.ok(Array.isArray(telegram.chats))
  step('GET /api/telegram trả đúng shape')

  const badWebhook = await request('/api/telegram/webhook/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', {
    method: 'POST',
    body: { update_id: 1 },
  })
  assert.equal(badWebhook.status, 403, 'Webhook sai secret phải bị từ chối')
  step('POST /api/telegram/webhook từ chối secret sai')

  // 9. Logout
  await logout()
  const finalStatus = ok(await request('/api/auth/status'), 'auth status sau logout')
  assert.equal(finalStatus.authenticated, false)
  step('POST /api/auth/logout')

  // 10. Đăng nhập lại lần cuối để chắc mật khẩu đã khôi phục
  await login()
  await logout()
  step('Đăng nhập lại bằng mật khẩu ban đầu')

  console.log(`\n✅ Tất cả ${passed} smoke test đã pass.`)
}

main().catch((error) => {
  console.error('\n❌ Smoke test thất bại:')
  console.error(error)
  process.exitCode = 1
})
