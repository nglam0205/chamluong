import { describe, expect, it } from 'vitest'
import type { Settings, Shift } from '../types'
import {
  computeDay,
  computePeriod,
  DEFAULT_SETTINGS,
  roundMinutes,
  shiftWorkedMinutes,
  spanMinutes,
  summarizeDays,
} from './calc'

const base: Settings = {
  ...DEFAULT_SETTINGS,
  hourlyRate: 60000,
  overtimeMultiplier: 1.5,
  standardHoursPerDay: 8,
  rounding: 'none',
}

function makeShift(overrides: Partial<Shift> = {}): Shift {
  return {
    id: Math.random().toString(36).slice(2),
    date: '2026-11-02',
    name: 'Ca làm',
    type: 'office',
    start: '08:00',
    end: '17:00',
    note: '',
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  }
}

describe('spanMinutes', () => {
  it('tính khoảng cách trong ngày', () => {
    expect(spanMinutes('08:00', '17:00')).toBe(540)
    expect(spanMinutes('08:00', '08:30')).toBe(30)
  })

  it('tự cộng 24h cho ca qua đêm', () => {
    expect(spanMinutes('22:00', '06:00')).toBe(480)
    expect(spanMinutes('23:30', '01:00')).toBe(90)
  })

  it('trả 0 khi giờ bắt đầu trùng giờ kết thúc', () => {
    expect(spanMinutes('08:00', '08:00')).toBe(0)
  })
})

describe('roundMinutes', () => {
  it('làm tròn theo quy tắc', () => {
    expect(roundMinutes(62, 'nearest_5')).toBe(60)
    expect(roundMinutes(63, 'nearest_5')).toBe(65)
    expect(roundMinutes(62, 'nearest_10')).toBe(60)
    expect(roundMinutes(68, 'nearest_10')).toBe(70)
    expect(roundMinutes(67, 'nearest_15')).toBe(60)
    expect(roundMinutes(68, 'nearest_15')).toBe(75)
    expect(roundMinutes(61, 'up_15')).toBe(75)
    expect(roundMinutes(60, 'up_15')).toBe(60)
    expect(roundMinutes(517, 'none')).toBe(517)
  })

  it('không trả số âm', () => {
    expect(roundMinutes(-30, 'nearest_15')).toBe(0)
  })
})

describe('shiftWorkedMinutes', () => {
  it('tính theo khoảng thời gian của ca', () => {
    const shift = makeShift({ start: '08:00', end: '17:00' })
    expect(shiftWorkedMinutes(shift, 'none')).toBe(540)
  })

  it('ca qua đêm được tính đúng', () => {
    const shift = makeShift({ start: '22:00', end: '06:00' })
    expect(shiftWorkedMinutes(shift, 'none')).toBe(480)
  })

  it('làm tròn giờ làm của ca', () => {
    const shift = makeShift({ start: '08:00', end: '16:08' })
    expect(shiftWorkedMinutes(shift, 'nearest_15')).toBe(495)
  })
})

describe('computeDay - lương và tăng ca', () => {
  it('tính lương cơ bản và tăng ca cho một ca 9 giờ', () => {
    const day = computeDay(
      '2026-11-02',
      [makeShift({ start: '08:00', end: '17:00' })],
      base,
    )

    expect(day.workedMinutes).toBe(540)
    expect(day.normalMinutes).toBe(480)
    expect(day.overtimeMinutes).toBe(60)
    expect(day.basePay).toBe(480000)
    expect(day.overtimePay).toBe(90000)
    expect(day.totalWage).toBe(570000)
  })

  it('cộng dồn tăng ca khi có nhiều ca trong ngày', () => {
    const shifts = [
      makeShift({ start: '08:00', end: '12:00', name: 'Sáng' }),
      makeShift({ start: '13:00', end: '19:00', name: 'Chiều' }),
    ]
    const day = computeDay('2026-11-02', shifts, base)

    expect(day.workedMinutes).toBe(600)
    expect(day.normalMinutes).toBe(480)
    expect(day.overtimeMinutes).toBe(120)
    expect(day.shifts[0].normalMinutes).toBe(240)
    expect(day.shifts[1].normalMinutes).toBe(240)
    expect(day.shifts[1].overtimeMinutes).toBe(120)
    expect(day.basePay).toBe(480000)
    expect(day.overtimePay).toBe(180000)
    expect(day.totalWage).toBe(660000)
  })

  it('sắp xếp ca theo giờ bắt đầu khi phân bổ tăng ca', () => {
    const shifts = [
      makeShift({ start: '18:00', end: '23:00', name: 'Tối' }),
      makeShift({ start: '08:00', end: '16:00', name: 'Ngày' }),
    ]
    const day = computeDay('2026-11-02', shifts, base)

    expect(day.shifts[0].shift.name).toBe('Ngày')
    expect(day.shifts[0].normalMinutes).toBe(480)
    expect(day.shifts[1].normalMinutes).toBe(0)
    expect(day.shifts[1].overtimeMinutes).toBe(300)
  })

  it('dùng lương/giờ riêng của ca nếu có', () => {
    const day = computeDay(
      '2026-11-02',
      [makeShift({ start: '08:00', end: '12:00', rateOverride: 100000 })],
      base,
    )
    expect(day.shifts[0].rate).toBe(100000)
    expect(day.basePay).toBe(400000)
  })

  it('tắt tăng ca thì trả toàn bộ giờ theo lương thường', () => {
    const settings = { ...base, overtimeEnabled: false, overtimeMultiplier: 2 }
    const day = computeDay(
      '2026-11-02',
      [makeShift({ start: '08:00', end: '18:00' })],
      settings,
    )
    expect(day.workedMinutes).toBe(600)
    expect(day.normalMinutes).toBe(600)
    expect(day.overtimeMinutes).toBe(0)
    expect(day.basePay).toBe(600000)
    expect(day.overtimePay).toBe(0)
    expect(day.totalWage).toBe(600000)
  })

  it('áp dụng hệ số tăng ca', () => {
    const settings = { ...base, overtimeMultiplier: 2 }
    const day = computeDay(
      '2026-11-02',
      [makeShift({ start: '08:00', end: '18:00' })],
      settings,
    )
    expect(day.overtimeMinutes).toBe(120)
    expect(day.overtimePay).toBe(240000)
  })

  it('làm tròn giờ có thể phát sinh tăng ca', () => {
    const settings = { ...base, rounding: 'nearest_15' as const }
    const day = computeDay(
      '2026-11-02',
      [makeShift({ start: '08:00', end: '16:08' })],
      settings,
    )
    expect(day.workedMinutes).toBe(495)
    expect(day.overtimeMinutes).toBe(15)
    expect(day.overtimePay).toBe(22500)
  })
})

describe('computePeriod', () => {
  it('trả về rỗng khi không có ca', () => {
    const summary = computePeriod([], base)
    expect(summary.workdays).toBe(0)
    expect(summary.totalWage).toBe(0)
    expect(summary.days).toEqual([])
  })

  it('tổng hợp nhiều ngày, kể cả ca qua đêm', () => {
    const shifts = [
      makeShift({ date: '2026-11-03', start: '22:00', end: '06:00', name: 'Đêm' }),
      makeShift({ date: '2026-11-02', start: '08:00', end: '16:00', name: 'Ngày' }),
      makeShift({ date: '2026-11-02', start: '18:00', end: '20:00', name: 'Tối' }),
    ]
    const summary = computePeriod(shifts, base)

    expect(summary.days.map((day) => day.date)).toEqual(['2026-11-02', '2026-11-03'])
    expect(summary.workdays).toBe(2)
    expect(summary.shiftCount).toBe(3)
    expect(summary.workedMinutes).toBe(600 + 480)
    expect(summary.normalMinutes).toBe(480 + 480)
    expect(summary.overtimeMinutes).toBe(120)
    expect(summary.basePay).toBe(480000 + 480000)
    expect(summary.overtimePay).toBe(180000)
    expect(summary.totalWage).toBe(1140000)
  })

  it('summarizeDays giữ lại danh sách ngày', () => {
    const day = computeDay('2026-11-02', [makeShift()], base)
    const summary = summarizeDays([day])
    expect(summary.days).toHaveLength(1)
    expect(summary.totalWage).toBe(day.totalWage)
  })
})
