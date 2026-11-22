import { describe, expect, it } from 'vitest'
import type { Settings, Shift } from '../types'
import { buildAttendanceText } from './attendanceText'
import { DEFAULT_SETTINGS } from './calc'

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  hourlyRate: 17000,
  overtimeEnabled: false,
  overtimeMultiplier: 1.5,
  standardHoursPerDay: 8,
  rounding: 'none',
  currency: '₫',
}

let seq = 0
function shift(date: string, start: string, end: string, name = 'Ca làm'): Shift {
  seq += 1
  return {
    id: `s${seq}`,
    date,
    name,
    type: 'custom',
    start,
    end,
    note: '',
    createdAt: 0,
    updatedAt: 0,
  }
}

describe('buildAttendanceText', () => {
  it('tạo bảng công nhiều ca, đúng thứ tự và tổng tháng', () => {
    const shifts = [
      shift('2026-11-12', '19:00', '23:00'),
      shift('2026-11-11', '19:00', '22:00'),
      shift('2026-11-10', '19:00', '22:00'),
      shift('2026-11-11', '07:00', '10:00'),
      shift('2026-10-31', '08:00', '09:00'),
    ]

    expect(buildAttendanceText(shifts, settings, '2026-11')).toBe(
      [
        '10/11 làm 19h về 22h',
        '11/11 làm 7h về 10h',
        '      làm 19h về 22h',
        '12/11 làm 19h về 23h',
        '',
        'Tổng giờ: 13 giờ',
        'Tổng lương: 221.000₫',
      ].join('\n'),
    )
  })

  it('đánh dấu ca qua đêm', () => {
    const shifts = [shift('2026-11-30', '22:00', '06:00', 'Ca đêm')]
    const text = buildAttendanceText(shifts, settings, '2026-11')
    expect(text).toContain('30/11 làm 22h về 6h (hôm sau)')
    expect(text).toContain('Tổng giờ: 8 giờ')
    expect(text).toContain('Tổng lương: 136.000₫')
  })

  it('chỉ xuất ngày có đi làm và báo tháng trống', () => {
    const shifts = [shift('2026-11-05', '08:00', '12:00')]
    expect(buildAttendanceText(shifts, settings, '2026-12')).toBe(
      'Tháng 12/2026 chưa có ngày công.',
    )
  })

  it('dùng đúng tổng lương khi bật tăng ca', () => {
    const otSettings = { ...settings, overtimeEnabled: true, overtimeMultiplier: 1.5 }
    const shifts = [shift('2026-11-03', '08:00', '18:00')]
    const text = buildAttendanceText(shifts, otSettings, '2026-11')
    expect(text).toContain('Tổng giờ: 10 giờ')
    expect(text).toContain('Tổng lương: 187.000₫')
  })
})
