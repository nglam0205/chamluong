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
const DEFAULT_CONFIG = {
  botToken: '',
  botUsername: '',
  enabled: true,
  notifyTime: '23:59',
  registrationCode: '',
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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const pad2 = (value) => String(value).padStart(2, '0')

function makeCode() {
  let code = ''
  for (let index = 0; index < 6; index += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  }
  return code
}

function localDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function localMonthKey(date) {
  return localDateKey(date).slice(0, 7)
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

export function createTelegramBot({ db, log = console.log }) {
  const getSetting = db.prepare('SELECT data FROM settings WHERE key=?')
  const putSetting = db.prepare(
    "INSERT INTO settings(key,data) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data",
  )
  const selectChats = db.prepare(
    'SELECT chat_id, title, username, registered_at FROM telegram_chats ORDER BY registered_at',
  )
  const selectChat = db.prepare('SELECT 1 FROM telegram_chats WHERE chat_id=?')
  const insertChat = db.prepare(
    'INSERT INTO telegram_chats(chat_id,title,username,registered_at) VALUES(?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET title=excluded.title, username=excluded.username',
  )
  const deleteChat = db.prepare('DELETE FROM telegram_chats WHERE chat_id=?')
  const clearChats = db.prepare('DELETE FROM telegram_chats')

  let running = false
  let generation = 0
  let controller = null
  let botUsername = ''
  let lastError = ''
  let schedulerStarted = false
  let dailyBusy = false
  let retryTimer = null

  function loadConfig() {
    let config = { ...DEFAULT_CONFIG }
    const row = getSetting.get(CONFIG_KEY)
    if (row) {
      try {
        config = { ...config, ...JSON.parse(row.data) }
      } catch {
        // Dữ liệu hỏng: dùng cấu hình mặc định.
      }
    }
    if (!config.registrationCode) {
      config.registrationCode = makeCode()
      saveConfig(config)
    }
    return config
  }

  function saveConfig(config) {
    putSetting.run(CONFIG_KEY, JSON.stringify(config))
  }

  function chats() {
    return selectChats.all().map((row) => ({
      chatId: String(row.chat_id),
      title: row.title,
      username: row.username || '',
      registeredAt: row.registered_at,
    }))
  }

  function isRegistered(chatId) {
    return Boolean(selectChat.get(String(chatId)))
  }

  function appSettings() {
    const row = getSetting.get('main')
    if (!row) return { ...DEFAULT_SETTINGS }
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(row.data) }
    } catch {
      return { ...DEFAULT_SETTINGS }
    }
  }

  function allShifts() {
    return db
      .prepare('SELECT data FROM shifts ORDER BY date, start')
      .all()
      .map((row) => JSON.parse(row.data))
  }

  function status() {
    const config = loadConfig()
    return {
      configured: Boolean(config.botToken),
      tokenHint: config.botToken ? `••••${config.botToken.slice(-4)}` : '',
      enabled: config.enabled !== false,
      notifyTime: config.notifyTime || '23:59',
      botUsername: botUsername || config.botUsername || '',
      registrationCode: config.registrationCode,
      chats: chats(),
      lastError,
      lastSentDate: config.lastSentDate || '',
      running,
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
    const config = loadConfig()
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
    const config = loadConfig()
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

  function targetChats(chatId) {
    const list = chats()
    if (chatId) {
      const found = list.find((chat) => chat.chatId === String(chatId))
      if (!found) throw new Error('Không tìm thấy tài khoản Telegram này.')
      return [found]
    }
    if (list.length === 0) throw new Error('Chưa có tài khoản Telegram nào đăng ký nhận thông báo.')
    return list
  }

  async function sendTest(chatId) {
    const targets = targetChats(chatId)
    const result = { sent: 0, failed: 0, errors: [] }
    for (const chat of targets) {
      try {
        await sendMessage(
          chat.chatId,
          `🔔 Tin nhắn thử từ Chấm công\n\nKết nối Telegram đã hoạt động tốt.\nThời gian: ${new Date().toLocaleString(
            'vi-VN',
            { hour12: false },
          )}`,
        )
        result.sent += 1
      } catch (error) {
        result.failed += 1
        result.errors.push(`${chat.title}: ${error.message}`)
      }
    }
    return result
  }

  function buildNotification(kind, month) {
    const settings = appSettings()
    const shifts = allShifts()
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
    const targets = targetChats(chatId)
    const payload = buildNotification(kind, month)
    if (payload.needsXlsx) {
      const settings = appSettings()
      payload.document.buffer = await buildPayrollXlsx(allShifts(), settings, payload.month)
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

  function ensureScheduler() {
    if (schedulerStarted) return
    schedulerStarted = true
    const timer = setInterval(() => {
      void maybeSendDaily()
    }, 15_000)
    timer.unref?.()
  }

  async function maybeSendDaily() {
    if (dailyBusy) return
    const config = loadConfig()
    if (!config.botToken || config.enabled === false) return

    const now = new Date()
    const today = localDateKey(now)
    if (config.lastSentDate === today) return

    const [hour, minute] = String(config.notifyTime || '23:59')
      .split(':')
      .map(Number)
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0)
    if (now < target) return
    if (now.getTime() - target.getTime() > 15 * 60 * 1000) return

    const targets = chats()
    if (targets.length === 0) return

    dailyBusy = true
    const marked = loadConfig()
    marked.lastSentDate = today
    saveConfig(marked)

    try {
      const daily = buildDailyAttendanceText(allShifts(), appSettings(), today)
      const text = `${daily.title}\n\n${daily.text}`
      for (const chat of targets) {
        try {
          await sendMessage(chat.chatId, text)
        } catch (error) {
          log(`Telegram: không gửi được thông báo cho ${chat.chatId}: ${error.message}`)
        }
      }
      log(`Telegram: đã gửi thông báo chấm công ngày ${today} cho ${targets.length} tài khoản`)
    } finally {
      dailyBusy = false
    }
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
    const config = loadConfig()

    if (['start', 'batdau', 'dangky', 'register'].includes(command)) {
      if (isRegistered(chatId)) {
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
      insertChat.run(chatId, chatTitle(chat).slice(0, 240), chat.username || '', Date.now())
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
      deleteChat.run(chatId)
      await reply(chatId, 'Đã hủy đăng ký nhận thông báo. Gửi /start <mã> để đăng ký lại.')
      return
    }

    if (!isRegistered(chatId)) {
      await reply(
        chatId,
        `Bạn chưa đăng ký nhận thông báo.\nGửi /start MÃ_ĐĂNG_KÝ để đăng ký.\nMã đăng ký có trong ứng dụng: Cài đặt → Bot Telegram.`,
      )
      return
    }

    if (['homnay', 'today', 'hn'].includes(command)) {
      const daily = buildDailyAttendanceText(allShifts(), appSettings(), localDateKey(new Date()))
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
      const text = buildAttendanceText(allShifts(), appSettings(), month)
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
      const settings = appSettings()
      const shifts = allShifts()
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
      const settings = appSettings()
      const shifts = allShifts()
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

  async function pollLoop(myGeneration) {
    while (running && myGeneration === generation) {
      const config = loadConfig()
      if (!config.botToken) {
        await sleep(1500)
        continue
      }

      controller = new AbortController()
      const pollController = controller
      try {
        const updates = await telegramApi(
          config.botToken,
          'getUpdates',
          {
            offset: Number(config.lastUpdateId || 0) + 1,
            timeout: 25,
            allowed_updates: ['message'],
          },
          pollController.signal,
        )
        if (!running || myGeneration !== generation) break

        if (updates.length > 0) {
          const next = loadConfig()
          next.lastUpdateId = Math.max(
            Number(next.lastUpdateId || 0),
            ...updates.map((update) => update.update_id),
          )
          saveConfig(next)
          for (const update of updates) {
            try {
              await handleUpdate(update)
            } catch (error) {
              log(`Telegram: lỗi xử lý tin nhắn: ${error.message}`)
            }
          }
          lastError = ''
        }
      } catch (error) {
        if (!running || myGeneration !== generation) break
        if (error.name === 'AbortError') break
        lastError = error.message
        log(`Telegram polling: ${error.message}`)
        await sleep(5000)
      } finally {
        if (controller === pollController) controller = null
      }
    }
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

  async function start() {
    ensureScheduler()
    if (running) return

    const config = loadConfig()
    if (!config.botToken) return

    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = null
    }

    generation += 1
    const myGeneration = generation
    running = true

    try {
      const me = await verifyToken(config.botToken)
      botUsername = me.username || ''
      if (config.botUsername !== botUsername) {
        const next = loadConfig()
        next.botUsername = botUsername
        saveConfig(next)
      }
      await telegramApi(config.botToken, 'deleteWebhook', { drop_pending_updates: false }).catch(
        () => {},
      )
      await setCommands(config.botToken).catch(() => {})
      lastError = ''
      log(`Telegram bot @${botUsername} đã kết nối`)
      if (running && myGeneration === generation) {
        void pollLoop(myGeneration)
      }
    } catch (error) {
      lastError = `Không kết nối được bot: ${error.message}`
      running = false
      log(lastError)
      retryTimer = setTimeout(() => {
        retryTimer = null
        if (loadConfig().botToken) void start()
      }, 60_000)
      retryTimer.unref?.()
    }
  }

  async function stop() {
    running = false
    generation += 1
    if (controller) {
      controller.abort()
      controller = null
    }
    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
  }

  async function restart() {
    await stop()
    await start()
  }

  async function updateSettings({ botToken, enabled, notifyTime } = {}) {
    const config = loadConfig()
    let tokenChanged = false

    if (typeof botToken === 'string' && botToken.trim()) {
      const nextToken = botToken.trim()
      if (nextToken !== config.botToken) {
        const me = await verifyToken(nextToken)
        config.botToken = nextToken
        config.botUsername = me.username || ''
        botUsername = me.username || ''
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

    saveConfig(config)

    if (tokenChanged) await restart()
    else if (config.botToken && !running) void start()

    return status()
  }

  function regenerateCode() {
    const config = loadConfig()
    config.registrationCode = makeCode()
    saveConfig(config)
    return status()
  }

  function removeChat(chatId) {
    deleteChat.run(String(chatId))
    return status()
  }

  async function clear() {
    await stop()
    const config = loadConfig()
    config.botToken = ''
    config.botUsername = ''
    config.lastUpdateId = 0
    config.lastSentDate = ''
    saveConfig(config)
    clearChats.run()
    botUsername = ''
    lastError = ''
    return status()
  }

  return {
    start,
    stop,
    restart,
    status,
    updateSettings,
    regenerateCode,
    removeChat,
    sendTest,
    sendNow,
    clear,
    handleUpdate,
    maybeSendDaily,
  }
}
