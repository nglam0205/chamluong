import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from './attendance.mjs'
import { createTelegramBot } from './telegram.mjs'

const CHAT = { id: 999, first_name: 'An', username: 'an' }
const SHIFT = {
  id: 'shift-1',
  date: '2026-12-07',
  name: 'Hành chính',
  type: 'office',
  start: '08:00',
  end: '17:00',
  note: '',
  createdAt: 0,
  updatedAt: 0,
}

/** Adapter tối thiểu mô phỏng D1 trên DatabaseSync để test bot. */
function createD1(db) {
  return {
    prepare(sql) {
      let params = []
      const statement = {
        bind(...values) {
          params = values
          return statement
        },
        async first() {
          return db.prepare(sql).get(...params) ?? null
        },
        async all() {
          return { results: db.prepare(sql).all(...params), success: true }
        },
        async run() {
          return { success: true, meta: db.prepare(sql).run(...params) }
        },
      }
      return statement
    },
    async batch(statements) {
      const results = []
      for (const statement of statements) results.push(await statement.run())
      return results
    },
  }
}

function createDb() {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE settings (key TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE telegram_chats (chat_id TEXT PRIMARY KEY, title TEXT NOT NULL, username TEXT, registered_at INTEGER NOT NULL);
    CREATE TABLE shifts (id TEXT PRIMARY KEY, data TEXT NOT NULL, date TEXT NOT NULL, start TEXT NOT NULL);
  `)
  db.prepare("INSERT INTO settings(key,data) VALUES('main',?)").run(
    JSON.stringify({
      ...DEFAULT_SETTINGS,
      hourlyRate: 17000,
      overtimeEnabled: false,
      rounding: 'none',
      currency: '₫',
    }),
  )
  db.prepare("INSERT INTO settings(key,data) VALUES('telegram',?)").run(
    JSON.stringify({
      botToken: '123456:TEST',
      enabled: true,
      notifyTime: '23:59',
      registrationCode: 'ABC123',
      lastUpdateId: 0,
      lastSentDate: '',
    }),
  )
  db.prepare('INSERT INTO shifts(id,data,date,start) VALUES(?,?,?,?)').run(
    SHIFT.id,
    JSON.stringify(SHIFT),
    SHIFT.date,
    SHIFT.start,
  )
  return db
}

function messageUpdate(text) {
  return {
    update_id: 1,
    message: {
      message_id: 1,
      date: 0,
      chat: CHAT,
      from: CHAT,
      text,
    },
  }
}

describe('telegram bot commands', () => {
  let db
  let bot
  let sent
  let documents

  beforeEach(() => {
    db = createDb()
    sent = []
    documents = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, options = {}) => {
        const method = String(url).split('/').pop()
        if (method === 'sendMessage') {
          sent.push(JSON.parse(options.body))
        } else if (method === 'sendDocument') {
          documents.push(options.body)
        }
        return {
          ok: true,
          json: async () => ({ ok: true, result: true }),
        }
      }),
    )
    // 16:59:30 UTC = 23:59:30 giờ Việt Nam ngày 07/12/2026.
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-07T16:59:30Z'))
    bot = createTelegramBot({ env: { DB: createD1(db) }, log: () => {} })
  })

  afterEach(() => {
    db.close()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('từ chối mã đăng ký sai', async () => {
    await bot.handleUpdate(messageUpdate('/start SAI123'))
    expect((await bot.status()).chats).toHaveLength(0)
    expect(sent.at(-1).text).toContain('Mã đăng ký không đúng')
  })

  it('đăng ký thành công bằng mã', async () => {
    await bot.handleUpdate(messageUpdate('/start abc123'))
    const status = await bot.status()
    expect(status.chats).toHaveLength(1)
    expect(status.chats[0].title).toBe('An')
    expect(sent.at(-1).text).toContain('Đã đăng ký')
  })

  it('trả lời bảng công hôm nay sau khi đăng ký', async () => {
    await bot.handleUpdate(messageUpdate('/start ABC123'))
    await bot.handleUpdate(messageUpdate('/homnay'))
    expect(sent.at(-1).text).toContain('Chấm công ngày 07/12/2026')
    expect(sent.at(-1).text).toContain('07/12 làm 8h về 17h')
    expect(sent.at(-1).text).toContain('Tổng lương: 153.000₫')
  })

  it('trả lời bảng công theo tháng', async () => {
    await bot.handleUpdate(messageUpdate('/start ABC123'))
    await bot.handleUpdate(messageUpdate('/thang 12/2026'))
    expect(sent.at(-1).text).toContain('Bảng công Tháng 12/2026')
    expect(sent.at(-1).text).toContain('Tổng giờ: 9 giờ')
  })

  it('gửi bảng lương dạng text và CSV', async () => {
    await bot.handleUpdate(messageUpdate('/start ABC123'))
    await bot.handleUpdate(messageUpdate('/luong 12/2026'))
    expect(sent.at(-1).text).toContain('BẢNG LƯƠNG THÁNG 12/2026')
    expect(sent.at(-1).text).toContain('Tổng thu nhập: 153.000₫')
    expect(documents).toHaveLength(1)
  })

  it('hủy đăng ký', async () => {
    await bot.handleUpdate(messageUpdate('/start ABC123'))
    await bot.handleUpdate(messageUpdate('/huy'))
    expect((await bot.status()).chats).toHaveLength(0)
    expect(sent.at(-1).text).toContain('Đã hủy đăng ký')
  })

  it('yêu cầu đăng ký trước khi xem dữ liệu', async () => {
    await bot.handleUpdate(messageUpdate('/homnay'))
    expect(sent.at(-1).text).toContain('Bạn chưa đăng ký')
  })

  it('gửi thông báo chấm công đúng 23:59 và không gửi lặp lại', async () => {
    db.prepare(
      'INSERT INTO telegram_chats(chat_id,title,username,registered_at) VALUES(?,?,?,?)',
    ).run(String(CHAT.id), 'An', 'an', Date.now())

    await bot.maybeSendDaily()
    expect(sent.at(-1).text).toContain('Chấm công ngày 07/12/2026')
    expect(sent.at(-1).text).toContain('07/12 làm 8h về 17h')

    const count = sent.length
    await bot.maybeSendDaily()
    expect(sent.length).toBe(count)
  })

  it('không gửi thông báo khi chưa tới giờ hoặc đang tắt', async () => {
    db.prepare(
      'INSERT INTO telegram_chats(chat_id,title,username,registered_at) VALUES(?,?,?,?)',
    ).run(String(CHAT.id), 'An', 'an', Date.now())

    // 16:58 UTC = 23:58 giờ Việt Nam.
    vi.setSystemTime(new Date('2026-12-07T16:58:00Z'))
    await bot.maybeSendDaily()
    expect(sent).toHaveLength(0)

    const row = db.prepare("SELECT data FROM settings WHERE key='telegram'").get()
    const config = JSON.parse(row.data)
    config.enabled = false
    db.prepare("UPDATE settings SET data=? WHERE key='telegram'").run(JSON.stringify(config))

    vi.setSystemTime(new Date('2026-12-07T16:59:10Z'))
    await bot.maybeSendDaily()
    expect(sent).toHaveLength(0)
  })
})
