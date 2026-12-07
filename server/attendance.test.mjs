import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  buildAttendanceText,
  buildDailyAttendanceText,
  buildPayrollCsv,
  buildPayrollSummaryText,
  parseMonthArg,
  weekday,
} from './attendance.mjs'

const settings = {
  ...DEFAULT_SETTINGS,
  hourlyRate: 17000,
  overtimeEnabled: false,
  overtimeMultiplier: 1.5,
  standardHoursPerDay: 8,
  rounding: 'none',
  currency: '₫',
}

let seq = 0
function shift(date, start, end, name = 'Ca làm') {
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

  it('báo tháng trống', () => {
    const shifts = [shift('2026-11-05', '08:00', '12:00')]
    expect(buildAttendanceText(shifts, settings, '2026-12')).toBe(
      'Tháng 12/2026 chưa có ngày công.',
    )
  })
})

describe('buildDailyAttendanceText', () => {
  it('gồm ca trong ngày và lũy kế tháng', () => {
    const shifts = [
      shift('2026-12-07', '08:00', '12:00'),
      shift('2026-12-07', '13:00', '17:00'),
      shift('2026-12-06', '08:00', '17:00'),
    ]
    const result = buildDailyAttendanceText(shifts, settings, '2026-12-07')
    expect(result.title).toBe('🔔 Chấm công ngày 07/12/2026')
    expect(result.text).toContain('07/12 làm 8h về 12h')
    expect(result.text).toContain('      làm 13h về 17h')
    expect(result.text).toContain('Tổng giờ: 8 giờ')
    expect(result.text).toContain('Tổng lương: 136.000₫')
    expect(result.text).toContain('Lũy kế tháng: 2 ngày')
  })

  it('báo ngày chưa chấm công', () => {
    const result = buildDailyAttendanceText([], settings, '2026-12-07')
    expect(result.text).toContain('Hôm nay 07/12 chưa có chấm công.')
  })
})

describe('bảng lương', () => {
  it('tóm tắt lương tháng có tăng ca', () => {
    const otSettings = { ...settings, overtimeEnabled: true, overtimeMultiplier: 1.5 }
    const shifts = [shift('2026-12-03', '08:00', '18:00')]
    const text = buildPayrollSummaryText(shifts, otSettings, '2026-12')
    expect(text).toContain('BẢNG LƯƠNG THÁNG 12/2026')
    expect(text).toContain('Tổng giờ: 10 giờ')
    expect(text).toContain('Giờ tăng ca: 2 giờ')
    expect(text).toContain('Tổng thu nhập: 187.000₫')
  })

  it('xuất CSV có tiêu đề và dữ liệu', () => {
    const shifts = [shift('2026-12-03', '22:00', '06:00', 'Ca đêm')]
    const csv = buildPayrollCsv(shifts, settings, '2026-12')
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('Ngày,Thứ,Ca,Loại ca')
    expect(csv).toContain('03/12/2026,T5,Ca đêm,Khác,22:00,06:00 (+1),Có,8,8,0,136000')
  })
})

describe('tiện ích', () => {
  it('phân tích tháng linh hoạt', () => {
    expect(parseMonthArg('12/2026')).toBe('2026-12')
    expect(parseMonthArg('2026-12')).toBe('2026-12')
    expect(parseMonthArg('2026/1')).toBe('2026-01')
    expect(parseMonthArg('13/2026')).toBeNull()
    expect(parseMonthArg('abc')).toBeNull()
  })

  it('tính thứ trong tuần', () => {
    expect(weekday('2026-12-07')).toBe('T2')
    expect(weekday('2026-12-06')).toBe('CN')
  })
})
