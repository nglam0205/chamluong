import { describe, expect, it } from 'vitest'
import { formatClockShort, parseTimeInput } from './time'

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
