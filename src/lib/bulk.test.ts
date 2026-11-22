import { describe, expect, it } from 'vitest'
import type { Shift, ShiftTemplate } from '../types'
import { DEFAULT_SETTINGS } from './calc'
import {
  datesInRange,
  entriesFromShifts,
  entriesFromTemplates,
  filterWeekdays,
  MAX_BULK_SHIFTS_PER_DAY,
  planBulkApply,
  planBulkLeave,
  previewBulkApply,
  summarizeConflictDates,
} from './bulk'

const templates: ShiftTemplate[] = [
  {
    id: 'morning',
    name: 'Ca sáng',
    type: 'morning',
    start: '06:00',
    end: '12:00',
  },
  {
    id: 'office',
    name: 'Hành chính',
    type: 'office',
    start: '08:00',
    end: '17:00',
  },
]

const existing: Shift[] = [
  {
    id: 'old-1',
    date: '2026-11-02',
    name: 'Ca cũ',
    type: 'office',
    start: '08:00',
    end: '17:00',
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 'old-2',
    date: '2026-11-02',
    name: 'Ca tối cũ',
    type: 'evening',
    start: '18:00',
    end: '22:00',
    createdAt: 1,
    updatedAt: 1,
  },
]

describe('bulk date selection', () => {
  it('tạo khoảng ngày bao gồm hai đầu và tự đổi thứ tự', () => {
    expect(datesInRange('2026-11-30', '2026-12-02')).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ])
    expect(datesInRange('2026-12-02', '2026-11-30')).toHaveLength(3)
  })

  it('chặn khoảng quá dài để giao diện không bị treo', () => {
    expect(() => datesInRange('2025-01-01', '2026-12-31')).toThrow('366')
  })

  it('lọc theo thứ trong tuần', () => {
    const dates = datesInRange('2026-11-01', '2026-11-07')
    expect(filterWeekdays(dates, [1, 2, 3, 4, 5])).toEqual([
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
    ])
    expect(filterWeekdays(dates, [0, 6])).toEqual(['2026-11-01', '2026-11-07'])
    expect(filterWeekdays(dates, [])).toEqual([])
  })
})

describe('bulk entries', () => {
  it('tạo nhiều ca mỗi ngày từ nhiều mẫu', () => {
    const entries = entriesFromTemplates(['2026-11-03', '2026-11-02'], templates)
    expect(entries.map((entry) => entry.date)).toEqual(['2026-11-02', '2026-11-03'])
    expect(entries[0].shifts).toHaveLength(2)
    expect(entries[0].shifts.map((shift) => shift.name)).toEqual([
      'Ca sáng',
      'Hành chính',
    ])
  })

  it('sao chép toàn bộ ca từ ngày nguồn sang ngày đích', () => {
    const entries = entriesFromShifts(['2026-11-05'], existing)
    expect(entries[0].shifts).toHaveLength(2)
    expect(entries[0].shifts[1]).toMatchObject({
      date: '2026-11-05',
      name: 'Ca tối cũ',
      start: '18:00',
      end: '22:00',
    })
  })
})

describe('bulk conflict planning', () => {
  const entries = entriesFromTemplates(['2026-11-02', '2026-11-03'], templates)

  it('bỏ qua toàn bộ ngày đã có ca', () => {
    const plan = planBulkApply(entries, existing, 'skip')
    expect(plan.conflictDates).toEqual(['2026-11-02'])
    expect(plan.skippedDates).toEqual(['2026-11-02'])
    expect(plan.skippedShiftCount).toBe(2)
    expect(plan.additions).toHaveLength(2)
    expect(plan.deletions).toHaveLength(0)
  })

  it('thêm tiếp vào ngày đã có ca và bỏ ca trùng giờ', () => {
    const plan = planBulkApply(entries, existing, 'append')
    expect(plan.skippedDates).toHaveLength(0)
    // Ca "Hành chính 08:00-17:00" trùng với ca cũ nên bị loại, còn 3 ca mới
    expect(plan.additions).toHaveLength(3)
    expect(plan.duplicateShiftCount).toBe(1)
    expect(plan.duplicateDates).toEqual(['2026-11-02'])
    expect(plan.deletions).toHaveLength(0)
  })

  it('cảnh báo nhưng vẫn giữ ca trùng khi ghi đè', () => {
    const plan = planBulkApply(entries, existing, 'overwrite')
    expect(plan.duplicateShiftCount).toBe(0)
    expect(plan.additions).toHaveLength(4)
  })

  it('loại ca trùng giờ ngay trong danh sách nhập', () => {
    const dup = entriesFromTemplates(['2026-11-03'], [...templates, templates[1]])
    const plan = planBulkApply(dup, [], 'append')
    expect(plan.additions).toHaveLength(2)
    expect(plan.duplicateShiftCount).toBe(1)
  })

  it('giới hạn số ca mỗi ngày để tránh treo giao diện', () => {
    const many = Array.from({ length: 15 }, (_, index) => ({
      ...templates[0],
      id: `t${index}`,
      start: `${String(6 + index).padStart(2, '0')}:00`,
      end: `${String(7 + index).padStart(2, '0')}:00`,
    }))
    const plan = planBulkApply(entriesFromTemplates(['2026-11-04'], many), [], 'append')
    expect(plan.additions).toHaveLength(MAX_BULK_SHIFTS_PER_DAY)
  })
})

describe('bulk preview', () => {
  const entries = entriesFromTemplates(['2026-11-02', '2026-11-03'], templates)

  it('ghi đè toàn bộ ca cũ của ngày bị trùng', () => {
    const plan = planBulkApply(entries, existing, 'overwrite')
    expect(plan.overwrittenDates).toEqual(['2026-11-02'])
    expect(plan.additions).toHaveLength(4)
    expect(plan.deletions.map((shift) => shift.id)).toEqual(['old-1', 'old-2'])
  })

  it('tính trước tổng của các ngày bị ảnh hưởng', () => {
    const preview = previewBulkApply(entries, existing, DEFAULT_SETTINGS, 'overwrite')
    expect(preview.summary.days).toHaveLength(2)
    expect(preview.summary.shiftCount).toBe(4)
    expect(preview.finalShiftCount).toBe(4)
    expect(preview.summary.totalWage).toBeGreaterThan(0)
  })
})

describe('bulk leave', () => {
  it('lấy đúng các ca của những ngày được đánh dấu nghỉ', () => {
    const plan = planBulkLeave(['2026-11-02', '2026-11-03'], existing)
    expect(plan.affectedDates).toEqual(['2026-11-02'])
    expect(plan.deletions.map((shift) => shift.id)).toEqual(['old-1', 'old-2'])
    expect(plan.dates).toEqual(['2026-11-02', '2026-11-03'])
  })
})

describe('bulk conflict summary', () => {
  it('đếm đúng ngày và số ca bị trùng', () => {
    expect(
      summarizeConflictDates(['2026-11-02', '2026-11-03'], existing),
    ).toEqual({
      conflictDates: ['2026-11-02'],
      conflictShiftCount: 2,
    })
  })
})
