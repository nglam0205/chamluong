import { timeToMinutes } from './calc'
import type { ShiftType } from '../types'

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

export interface ClockEdge {
  /** Giờ gốc dạng "HH:mm". */
  time: string
  /** Giờ hiển thị, kèm "(+1)" nếu kết thúc vào ngày hôm sau. */
  label: string
  /** Ca kết thúc vào ngày hôm sau (qua đêm). */
  overnight: boolean
  /** Số ngày chênh lệch của giờ kết thúc so với ngày bắt đầu. */
  dayOffset: number
}

/** Ca qua đêm khi giờ kết thúc nhỏ hơn giờ bắt đầu. */
export function isOvernight(start: string, end: string): boolean {
  return timeToMinutes(end) < timeToMinutes(start)
}

/** Ca đêm: được đánh dấu loại "Ca đêm" hoặc có giờ kết thúc sang ngày hôm sau. */
export function isNightShift(shift: {
  type: ShiftType
  start: string
  end: string
}): boolean {
  return shift.type === 'night' || isOvernight(shift.start, shift.end)
}

/**
 * Giờ kết thúc kèm dấu "(+1)" cho ca qua đêm.
 * Ví dụ: 22:00–06:00 -> về "06:00 (+1)".
 */
export function clockEdge(start: string, end: string): ClockEdge {
  const overnight = isOvernight(start, end)
  return {
    time: end,
    label: overnight ? `${end} (+1)` : end,
    overnight,
    dayOffset: overnight ? 1 : 0,
  }
}

/** "22:00 – 06:00 (+1)" */
export function formatClockRange(start: string, end: string): string {
  return `${start} – ${clockEdge(start, end).label}`
}

/**
 * Chọn ca có giờ kết thúc thực tế muộn nhất trong ngày.
 * Ca qua đêm được cộng thêm 24h để so sánh đúng với ca ban ngày.
 */
export function latestClockEnd<T extends { start: string; end: string }>(
  shifts: T[],
): T | undefined {
  let latest: T | undefined
  let latestEnd = Number.NEGATIVE_INFINITY
  for (const shift of shifts) {
    const end =
      timeToMinutes(shift.end) + (isOvernight(shift.start, shift.end) ? 1440 : 0)
    if (end > latestEnd) {
      latest = shift
      latestEnd = end
    }
  }
  return latest
}
