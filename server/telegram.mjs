import { randomBytes, timingSafeEqual } from 'node:crypto'
import {
  DEFAULT_SETTINGS,
  buildAttendanceText,
  buildDailyAttendanceText,
  buildPayrollCsv,
  buildPayrollSummaryText,
  buildPayrollXlsx,
  formatDate,
  monthLabel,
  parseMonthArg,
} from './attendance.mjs'

const CONFIG_KEY = 'telegram'
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const VN_OFFSET_MS = 7 * 60 * 60 * 1000
const DEFAULT_CONFIG = {
  botToken: '',
  botUsername: '',
  enabled: true,
  notifyTime: '23:59',
  registrationCode: '',
  webhookSecret: '',
  lastUpdateId: 0,
  lastSentDate: '',
}

const HELP_TEXT = [
  '🤖 Chấm công Bot',
  '',
  'Các lệnh:',
  '/start <mã> — đăng ký nhận thông báo',
  '/homnay — bảng công hôm nay',
  '/thang [MM/YYYY] — bảng công tháng',
  '/luong [MM/YYYY] — tổng lương + file CSV',
  '/excel [MM/YYYY] — xuất bảng lương Excel',
  '/huy — hủy đăng ký',
  '/help — xem trợ giúp',
  '',
  'Thông báo tự động lúc 23:59 hằng ngày.',
].join('\n')

const pad2 = (value) => String(value).padStart(2, '0')

function makeCode() {
  let code = ''
  for (let index = 0; index < 6; index += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  }
  return code
}

/** Workers chạy UTC, ứng dụng hiển thị theo giờ Việt Nam (UTC+7, không DST). */
function vnDate(date = new Date()) {
  return new Date(date.getTime() + VN_OFFSET_MS)
}

function localDateKey(date) {
  const value = vnDate(date)
  return `${value.getUTCFullYear()}-${pad2(value.getUTCMonth() + 1)}-${pad2(value.getUTCDate())}`
}

function localMonthKey(date) {
  return localDateKey(date).slice(0, 7)
}

function vnClock(date = new Date()) {
  const value = vnDate(date)
  return {
    dateKey: `${value.getUTCFullYear()}-${pad2(value.getUTCMonth() + 1)}-${pad2(value.getUTCDate())}`,
    hour: value.getUTCHours(),
    minute: value.getUTCMinutes(),
  }
}

function vnNowText(date = new Date()) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date)
}

function chatTitle(chat) {
  return (
    chat.title ||
    [chat.first_name, chat.last_name].filter(Boolean).join(' ') ||
    (chat.username ? `@${chat.username}` : String(chat.id))
  )
}

function splitMessage(text, max = 3900) {
  if (text.length <= max) return [text]
  const parts = []
  let rest = text
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max)
    if (cut < max * 0.4) cut = max
    parts.push(rest.slice(0, cut))
    rest = rest.slice(cut).replace(/^\n/, '')
  }
  if (rest) parts.push(rest)
  return parts
}

function isLocalOrigin(origin) {
  try {
    const { hostname } = new URL(origin)
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
  } catch {
    return true
  }
}

export function createTelegramBot({ env, log = console.log } = {}) {
  if (!env?.DB) throw new Error('Telegram bot cần binding D1 env.DB.')

  const all = async (sql, ...params) =>
    (await env.DB.prepare(sql).bind(...params).all()).results
  const one = (sql, ...params) => env.DB.prepare(sql).bind(...params).first()
  const run = (sql, ...params) => env.DB.prepare(sql).bind(...params).run()

  let lastError = ''

  async function loadConfig() {
    let config = { ...DEFAULT_CONFIG }
    const row = await one('SELECT data FROM settings WHERE key=?', CONFIG_KEY)
    if (row) {
      try {
        config = { ...config, ...JSON.parse(row.data) }
      } catch {
        // Dữ liệu hỏng: dùng cấu hình mặc định.
      }
    }
    let changed = false
    if (!config.registrationCode) {
      config.registrationCode = makeCode()
      changed = true
    }
    if (!config.webhookSecret) {
      config.webhookSecret = randomBytes(16).toString('hex')
      changed = true
    }
    if (changed) await saveConfig(config)
    return config
  }

  async function saveConfig(config) {
    await run(
      'INSERT INTO settings(key,data) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data',
      CONFIG_KEY,
      JSON.stringify(config),
    )
  }

  async function chats() {
    const rows = await all(
      'SELECT chat_id, title, username, registered_at FROM telegram_chats ORDER BY registered_at',
    )
    return rows.map((row) => ({
      chatId: String(row.chat_id),
      title: row.title,
      username: row.username || '',
      registeredAt: row.registered_at,
    }))
  }

  async function isRegistered(chatId) {
    return Boolean(await one('SELECT 1 FROM telegram_chats WHERE chat_id=?', String(chatId)))
  }

  async function appSettings() {
    const row = await one("SELECT data FROM settings WHERE key='main'")
    if (!row) return { ...DEFAULT_SETTINGS }
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(row.data) }
    } catch {
      return { ...DEFAULT_SETTINGS }
    }
  }

  async function allShifts() {
    const rows = await all('SELECT data FROM shifts ORDER BY date, start')
    return rows.map((row) => JSON.parse(row.data))
  }

  async function status() {
    const config = await loadConfig()
    return {
      configured: Boolean(config.botToken),
      tokenHint: config.botToken ? `••••${config.botToken.slice(-4)}` : '',
      enabled: config.enabled !== false,
      notifyTime: config.notifyTime || '23:59',
      botUsername: config.botUsername || '',
      registrationCode: config.registrationCode,
      chats: await chats(),
      lastError,
      lastSentDate: config.lastSentDate || '',
      // Không còn polling: bot chạy qua webhook + cron nên luôn "running"
      // khi đã có token.
      running: Boolean(config.botToken),
    }
  }

  async function telegramApi(token, method, payload = {}, signal) {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })
    const data = await response.json().catch(() => ({}))
    if (!data.ok) {
      throw new Error(data.description || `Telegram API lỗi (${response.status})`)
    }
    return data.result
  }

  async function verifyToken(token) {
    const me = await telegramApi(token, 'getMe')
    if (!me?.is_bot) throw new Error('Token không thuộc về một bot Telegram.')
    return me
  }

  async function sendMessage(chatId, text) {
    const config = await loadConfig()
    if (!config.botToken) throw new Error('Bot Telegram chưa được cấu hình.')
    for (const part of splitMessage(String(text))) {
      await telegramApi(config.botToken, 'sendMessage', {
        chat_id: chatId,
        text: part,
        disable_web_page_preview: true,
      })
    }
  }

  async function sendDocument(chatId, buffer, filename, caption = '', mimeType) {
    const config = await loadConfig()
    if (!config.botToken) throw new Error('Bot Telegram chưa được cấu hình.')
    const form = new FormData()
    form.append('chat_id', String(chatId))
    if (caption) form.append('caption', String(caption).slice(0, 1024))
    form.append(
      'document',
      new Blob([buffer], { type: mimeType || 'application/octet-stream' }),
      filename,
    )
    const response = await fetch(
      `https://api.telegram.org/bot${config.botToken}/sendDocument`,
      { method: 'POST', body: form },
    )
    const data = await response.json().catch(() => ({}))
    if (!data.ok) throw new Error(data.description || 'Không gửi được tệp qua Telegram.')
    return data.result
  }

  async function targetChats(chatId) {
    const list = await chats()
    if (chatId) {
      const found = list.find((chat) => chat.chatId === String(chatId))
      if (!found) throw new Error('Không tìm thấy tài khoản Telegram này.')
      return [found]
    }
    if (list.length === 0) throw new Error('Chưa có tài khoản Telegram nào đăng ký nhận thông báo.')
    return list
  }

  async function sendTest(chatId) {
    const targets = await targetChats(chatId)
    const result = { sent: 0, failed: 0, errors: [] }
    for (const chat of targets) {
      try {
        await sendMessage(
          chat.chatId,
          `🔔 Tin nhắn thử từ Chấm công\n\nKết nối Telegram đã hoạt động tốt.\nThời gian: ${vnNowText()}`,
        )
        result.sent += 1
      } catch (error) {
        result.failed += 1
        result.errors.push(`${chat.title}: ${error.message}`)
      }
    }
    return result
  }

  async function buildNotification(kind, month) {
    const settings = await appSettings()
    const shifts = await allShifts()
    const now = new Date()
    const targetMonth = parseMonthArg(month) || localMonthKey(now)

    if (kind === 'today') {
      const daily = buildDailyAttendanceText(shifts, settings, localDateKey(now))
      return {
        text: `${daily.title}\n\n${daily.text}`,
        document: null,
      }
    }

    if (kind === 'month') {
      return {
        text: `📅 Bảng công ${monthLabel(targetMonth)}\n\n${buildAttendanceText(
          shifts,
          settings,
          targetMonth,
        )}`,
        document: null,
      }
    }

    if (kind === 'payroll') {
      return {
        text: buildPayrollSummaryText(shifts, settings, targetMonth),
        document: {
          filename: `bang-luong-${targetMonth}.csv`,
          mimeType: 'text/csv;charset=utf-8',
          buffer: buildPayrollCsv(shifts, settings, targetMonth),
          caption: `Bảng lương chi tiết ${monthLabel(targetMonth)}`,
        },
      }
    }

    if (kind === 'excel') {
      return {
        text: buildPayrollSummaryText(shifts, settings, targetMonth),
        document: {
          filename: `bang-luong-${targetMonth}.xlsx`,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          buffer: null,
          caption: `Bảng lương Excel ${monthLabel(targetMonth)}`,
        },
        needsXlsx: true,
        month: targetMonth,
      }
    }

    throw new Error('Loại thông báo không hợp lệ.')
  }

  async function sendNow(kind, month, chatId) {
    const targets = await targetChats(chatId)
    const payload = await buildNotification(kind, month)
    if (payload.needsXlsx) {
      const settings = await appSettings()
      payload.document.buffer = await buildPayrollXlsx(await allShifts(), settings, payload.month)
    }

    const result = { sent: 0, failed: 0, errors: [] }
    for (const chat of targets) {
      try {
        await sendMessage(chat.chatId, payload.text)
        if (payload.document) {
          await sendDocument(
            chat.chatId,
            payload.document.buffer,
            payload.document.filename,
            payload.document.caption,
            payload.document.mimeType,
          )
        }
        result.sent += 1
      } catch (error) {
        result.failed += 1
        result.errors.push(`${chat.title}: ${error.message}`)
      }
    }
    return result
  }

  /**
   * Cron Trigger gọi hàm này. Chỉ gửi khi đang trong cửa sổ 15 phút sau giờ
   * thông báo đã cấu hình và chưa gửi trong ngày (giờ Việt Nam).
   */
  async function runDailyReminder() {
    const config = await loadConfig()
    if (!config.botToken || config.enabled === false) return

    const clock = vnClock()
    if (config.lastSentDate === clock.dateKey) return

    const [hour, minute] = String(config.notifyTime || '23:59')
      .split(':')
      .map(Number)
    const targetMinutes = hour * 60 + minute
    const nowMinutes = clock.hour * 60 + clock.minute
    if (nowMinutes < targetMinutes) return
    if (nowMinutes - targetMinutes > 15) return

    const targets = await chats()
    if (targets.length === 0) return

    const marked = await loadConfig()
    marked.lastSentDate = clock.dateKey
    await saveConfig(marked)

    const daily = buildDailyAttendanceText(await allShifts(), await appSettings(), clock.dateKey)
    const text = `${daily.title}\n\n${daily.text}`
    for (const chat of targets) {
      try {
        await sendMessage(chat.chatId, text)
      } catch (error) {
        log(`Telegram: không gửi được thông báo cho ${chat.chatId}: ${error.message}`)
      }
    }
    log(`Telegram: đã gửi thông báo chấm công ngày ${clock.dateKey} cho ${targets.length} tài khoản`)
  }

  function reply(chatId, text) {
    return sendMessage(chatId, text).catch((error) => {
      log(`Telegram: không trả lời được ${chatId}: ${error.message}`)
    })
  }

  async function handleUpdate(update) {
    const message = update.message
    if (!message?.chat || !message.text) return
    const chat = message.chat
    const chatId = String(chat.id)
    const raw = String(message.text).trim()
    if (!raw) return

    const [head, ...args] = raw.split(/\s+/)
    const command = head.startsWith('/')
      ? head.slice(1).split('@')[0].toLowerCase()
      : head.toLowerCase()
    const config = await loadConfig()

    if (['start', 'batdau', 'dangky', 'register'].includes(command)) {
      if (await isRegistered(chatId)) {
        await reply(
          chatId,
          `Bạn đã đăng ký nhận thông báo chấm công.\nGiờ thông báo: ${config.notifyTime} hằng ngày.\nGõ /help để xem các lệnh.`,
        )
        return
      }
      const code = (args[0] || '').trim().toUpperCase()
      if (!code) {
        await reply(
          chatId,
          `Chào ${chatTitle(chat)}!\n\nĐể đăng ký nhận thông báo, hãy gửi:\n/start MÃ_ĐĂNG_KÝ\n\nMã đăng ký có trong ứng dụng: Cài đặt → Bot Telegram.`,
        )
        return
      }
      if (code !== String(config.registrationCode).toUpperCase()) {
        await reply(
          chatId,
          'Mã đăng ký không đúng hoặc đã hết hiệu lực. Hãy lấy mã mới trong ứng dụng: Cài đặt → Bot Telegram.',
        )
        return
      }
      await run(
        'INSERT INTO telegram_chats(chat_id,title,username,registered_at) VALUES(?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET title=excluded.title, username=excluded.username',
        chatId,
        chatTitle(chat).slice(0, 240),
        chat.username || '',
        Date.now(),
      )
      await reply(
        chatId,
        `✅ Đã đăng ký nhận thông báo chấm công.\n\nGiờ thông báo: ${config.notifyTime} hằng ngày.\nGõ /help để xem các lệnh.`,
      )
      return
    }

    if (['help', 'trogiup', 'huongdan'].includes(command)) {
      await reply(chatId, HELP_TEXT)
      return
    }

    if (['huy', 'unregister', 'stop'].includes(command)) {
      await run('DELETE FROM telegram_chats WHERE chat_id=?', chatId)
      await reply(chatId, 'Đã hủy đăng ký nhận thông báo. Gửi /start <mã> để đăng ký lại.')
      return
    }

    if (!(await isRegistered(chatId))) {
      await reply(
        chatId,
        `Bạn chưa đăng ký nhận thông báo.\nGửi /start MÃ_ĐĂNG_KÝ để đăng ký.\nMã đăng ký có trong ứng dụng: Cài đặt → Bot Telegram.`,
      )
      return
    }

    if (['homnay', 'today', 'hn'].includes(command)) {
      const daily = buildDailyAttendanceText(
        await allShifts(),
        await appSettings(),
        localDateKey(new Date()),
      )
      await reply(chatId, `${daily.title}\n\n${daily.text}`)
      return
    }

    if (['thang', 'month', 'thangnay', 'bangcong'].includes(command)) {
      const monthArg = args[0]
      const month = monthArg ? parseMonthArg(monthArg) : localMonthKey(new Date())
      if (monthArg && !month) {
        await reply(chatId, 'Tháng không hợp lệ. Dùng dạng MM/YYYY hoặc YYYY-MM, ví dụ /thang 12/2026.')
        return
      }
      const text = buildAttendanceText(await allShifts(), await appSettings(), month)
      await reply(chatId, `📅 Bảng công ${monthLabel(month)}\n\n${text}`)
      return
    }

    if (['luong', 'payroll', 'bangluong'].includes(command)) {
      const monthArg = args[0]
      const month = monthArg ? parseMonthArg(monthArg) : localMonthKey(new Date())
      if (monthArg && !month) {
        await reply(chatId, 'Tháng không hợp lệ. Dùng dạng MM/YYYY hoặc YYYY-MM, ví dụ /luong 12/2026.')
        return
      }
      const settings = await appSettings()
      const shifts = await allShifts()
      await reply(chatId, buildPayrollSummaryText(shifts, settings, month))
      try {
        await sendDocument(
          chatId,
          buildPayrollCsv(shifts, settings, month),
          `bang-luong-${month}.csv`,
          `Bảng lương chi tiết ${monthLabel(month)}`,
          'text/csv;charset=utf-8',
        )
      } catch (error) {
        await reply(chatId, `Không gửi được file CSV: ${error.message}`)
      }
      return
    }

    if (['excel', 'xlsx'].includes(command)) {
      const monthArg = args[0]
      const month = monthArg ? parseMonthArg(monthArg) : localMonthKey(new Date())
      if (monthArg && !month) {
        await reply(chatId, 'Tháng không hợp lệ. Dùng dạng MM/YYYY hoặc YYYY-MM, ví dụ /excel 12/2026.')
        return
      }
      const settings = await appSettings()
      const shifts = await allShifts()
      await reply(chatId, buildPayrollSummaryText(shifts, settings, month))
      try {
        const buffer = await buildPayrollXlsx(shifts, settings, month)
        await sendDocument(
          chatId,
          buffer,
          `bang-luong-${month}.xlsx`,
          `Bảng lương Excel ${monthLabel(month)}`,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
      } catch (error) {
        await reply(chatId, `Không tạo được file Excel: ${error.message}`)
      }
      return
    }

    await reply(chatId, `Không hiểu lệnh "${raw}".\n\n${HELP_TEXT}`)
  }

  async function setCommands(token) {
    const commands = [
      { command: 'start', description: 'Đăng ký nhận thông báo' },
      { command: 'homnay', description: 'Bảng công hôm nay' },
      { command: 'thang', description: 'Bảng công theo tháng' },
      { command: 'luong', description: 'Tổng lương + file CSV' },
      { command: 'excel', description: 'Xuất bảng lương Excel' },
      { command: 'huy', description: 'Hủy đăng ký' },
      { command: 'help', description: 'Xem trợ giúp' },
    ]
    await telegramApi(token, 'setMyCommands', { commands })
  }

  /**
   * Đăng ký webhook với Telegram. Workers không thể long-poll getUpdates nên
   * bot nhận lệnh qua POST /api/telegram/webhook/<webhookSecret>.
   */
  async function ensureWebhook(config, origin) {
    if (!config.botToken || !origin || isLocalOrigin(origin)) return false
    const url = `${origin.replace(/\/+$/, '')}/api/telegram/webhook/${config.webhookSecret}`
    await telegramApi(config.botToken, 'setWebhook', {
      url,
      allowed_updates: ['message'],
      drop_pending_updates: false,
      secret_token: config.webhookSecret,
    })
    await setCommands(config.botToken).catch(() => {})
    return true
  }

  async function verifyWebhookSecret(secret) {
    const config = await loadConfig()
    if (!config.webhookSecret || !secret) return false
    const a = Buffer.from(String(secret))
    const b = Buffer.from(String(config.webhookSecret))
    return a.length === b.length && timingSafeEqual(a, b)
  }

  async function updateSettings({ botToken, enabled, notifyTime } = {}, options = {}) {
    const config = await loadConfig()
    let tokenChanged = false

    if (typeof botToken === 'string' && botToken.trim()) {
      const nextToken = botToken.trim()
      if (nextToken !== config.botToken) {
        const me = await verifyToken(nextToken)
        config.botToken = nextToken
        config.botUsername = me.username || ''
        tokenChanged = true
        lastError = ''
      }
    }

    if (typeof enabled === 'boolean') config.enabled = enabled

    if (typeof notifyTime === 'string') {
      const nextTime = notifyTime.trim()
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(nextTime)) {
        throw new Error('Giờ thông báo cần có dạng HH:mm, ví dụ 23:59.')
      }
      config.notifyTime = nextTime
    }

    await saveConfig(config)

    try {
      await ensureWebhook(config, options.origin)
    } catch (error) {
      lastError = `Không đăng ký được webhook: ${error.message}`
      log(lastError)
      if (tokenChanged) throw error
    }

    return status()
  }

  async function regenerateCode() {
    const config = await loadConfig()
    config.registrationCode = makeCode()
    await saveConfig(config)
    return status()
  }

  async function removeChat(chatId) {
    await run('DELETE FROM telegram_chats WHERE chat_id=?', String(chatId))
    return status()
  }

  async function clear() {
    const config = await loadConfig()
    const token = config.botToken
    config.botToken = ''
    config.botUsername = ''
    config.lastUpdateId = 0
    config.lastSentDate = ''
    await saveConfig(config)
    await run('DELETE FROM telegram_chats')
    if (token) {
      await telegramApi(token, 'deleteWebhook', { drop_pending_updates: false }).catch(() => {})
    }
    lastError = ''
    return status()
  }

  return {
    status,
    updateSettings,
    regenerateCode,
    removeChat,
    sendTest,
    sendNow,
    clear,
    handleUpdate,
    runDailyReminder,
    maybeSendDaily: runDailyReminder,
    ensureWebhook,
    verifyWebhookSecret,
  }
}
