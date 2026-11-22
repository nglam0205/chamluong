import { describe, expect, it } from 'vitest'
import { dateToMonthKey, isDateInMonth } from './format'

describe('calendar month keys', () => {
  it('giữ đúng tháng khi chọn ngày đầu/cuối tháng', () => {
    expect(dateToMonthKey('2026-11-30')).toBe('2026-11')
    expect(dateToMonthKey('2026-12-01')).toBe('2026-12')
  })

  it('chuyển đúng năm khi qua 31/12 và 01/01', () => {
    expect(dateToMonthKey('2026-12-31')).toBe('2026-12')
    expect(dateToMonthKey('2027-01-01')).toBe('2027-01')
  })

  it('xác định ngày thuộc tháng hiển thị', () => {
    expect(isDateInMonth('2026-11', '2026-11-30')).toBe(true)
    expect(isDateInMonth('2026-11', '2026-12-01')).toBe(false)
    expect(isDateInMonth('2027-01', '2026-12-31')).toBe(false)
  })
})
