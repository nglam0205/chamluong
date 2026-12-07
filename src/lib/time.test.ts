import { describe, expect, it } from 'vitest'
import {
  clockEdge,
  formatClockRange,
  formatClockShort,
  latestClockEnd,
  parseTimeInput,
} from './time'

describe('parseTimeInput', () => {
  it('nhận giờ nhập tay phổ biến', () => {
    expect(parseTimeInput('8')).toBe('08:00')
    expect(parseTimeInput('8h')).toBe('08:00')
    expect(parseTimeInput('8h30')).toBe('08:30')
    expect(parseTimeInput('8:30')).toBe('08:30')
    expect(parseTimeInput('8.15')).toBe('08:15')
    expect(parseTimeInput('19:5')).toBe('19:05')
    expect(parseTimeInput('830')).toBe('08:30')
    expect(parseTimeInput('0830')).toBe('08:30')
    expect(parseTimeInput('930')).toBe('09:30')
    expect(parseTimeInput('2345')).toBe('23:45')
    expect(parseTimeInput('23h45')).toBe('23:45')
  })

  it('từ chối giờ không hợp lệ', () => {
    expect(parseTimeInput('')).toBeNull()
    expect(parseTimeInput('abc')).toBeNull()
    expect(parseTimeInput('24:00')).toBeNull()
    expect(parseTimeInput('12:60')).toBeNull()
    expect(parseTimeInput('999')).toBeNull()
    expect(parseTimeInput('12:345')).toBeNull()
  })
})

describe('formatClockShort', () => {
  it('bỏ phút 00 và giữ phút lẻ', () => {
    expect(formatClockShort('19:00')).toBe('19h')
    expect(formatClockShort('07:00')).toBe('7h')
    expect(formatClockShort('06:30')).toBe('6h30')
    expect(formatClockShort('22:45')).toBe('22h45')
  })
})

describe('ca qua đêm', () => {
  it('đánh dấu (+1) cho giờ kết thúc qua đêm', () => {
    expect(clockEdge('22:00', '06:00')).toEqual({
      time: '06:00',
      label: '06:00 (+1)',
      overnight: true,
      dayOffset: 1,
    })
    expect(clockEdge('08:00', '17:00')).toEqual({
      time: '17:00',
      label: '17:00',
      overnight: false,
      dayOffset: 0,
    })
    expect(formatClockRange('22:00', '06:00')).toBe('22:00 – 06:00 (+1)')
  })

  it('chọn ca kết thúc muộn nhất kể cả khi ca khác bắt đầu sau', () => {
    const night = { start: '22:00', end: '06:00' }
    const late = { start: '23:00', end: '23:30' }
    expect(latestClockEnd([late, night])).toBe(night)
  })
})
