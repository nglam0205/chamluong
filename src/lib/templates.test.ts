import { describe, expect, it } from 'vitest'
import { DEFAULT_TEMPLATES, makeTemplate, sortTemplates, templateToShiftInput } from './templates'
import { parseTimeInput } from './time'

describe('shift templates', () => {
  it('có bộ mẫu mặc định hợp lệ', () => {
    expect(DEFAULT_TEMPLATES.length).toBeGreaterThanOrEqual(5)
    for (const template of DEFAULT_TEMPLATES) {
      expect(parseTimeInput(template.start)).toBe(template.start)
      expect(parseTimeInput(template.end)).toBe(template.end)
      expect(template.name.length).toBeGreaterThan(0)
    }
  })

  it('sắp xếp mẫu theo giờ bắt đầu', () => {
    const sorted = sortTemplates([
      { id: 'b', name: 'B', type: 'evening', start: '18:00', end: '22:00' },
      { id: 'a', name: 'A', type: 'morning', start: '06:00', end: '12:00' },
    ])
    expect(sorted.map((item) => item.id)).toEqual(['a', 'b'])
  })

  it('chuyển mẫu thành ca làm đúng ngày', () => {
    const template = makeTemplate({
      name: '  Ca test  ',
      type: 'office',
      start: '08:00',
      end: '17:00',
    })
    expect(template.name).toBe('Ca test')
    const input = templateToShiftInput(template, '2026-11-17')
    expect(input).toMatchObject({
      date: '2026-11-17',
      name: 'Ca test',
      start: '08:00',
      end: '17:00',
    })
  })
})
