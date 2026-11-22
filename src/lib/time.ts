export function pad2(value: number): string {
  return String(Math.max(0, Math.trunc(value))).padStart(2, '0')
}

/**
 * Chấp nhận nhiều kiểu nhập giờ: 8, 8h, 8h30, 8:30, 8.30, 830, 0830, 23h45.
 * Trả về "HH:mm" hoặc null nếu không hợp lệ.
 */
export function parseTimeInput(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '')
  if (!cleaned) return null

  let hour: number | null = null
  let minute: number | null = null

  const hm = cleaned.match(/^(\d{1,2})[h:.,](\d{1,2})?$/)
  if (hm) {
    hour = Number(hm[1])
    minute = hm[2] == null || hm[2] === '' ? 0 : Number(hm[2])
  } else if (/^\d{3,4}$/.test(cleaned)) {
    hour = Number(cleaned.slice(0, -2))
    minute = Number(cleaned.slice(-2))
  } else if (/^\d{1,2}$/.test(cleaned)) {
    hour = Number(cleaned)
    minute = 0
  }

  if (hour == null || minute == null) return null
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  return `${pad2(hour)}:${pad2(minute)}`
}

export function formatClockShort(time: string): string {
  const [h = '0', m = '0'] = time.split(':')
  const hour = Number(h)
  const minute = Number(m)
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return time
  return minute === 0 ? `${hour}h` : `${hour}h${pad2(minute)}`
}
