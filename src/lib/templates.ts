import type { ShiftInput, ShiftTemplate, ShiftType, TemplateInput } from '../types'
import { timeToMinutes } from './calc'
import { makeId } from './backup'

export const DEFAULT_TEMPLATES: ShiftTemplate[] = [
  {
    id: 'tpl-morning',
    name: 'Ca sáng',
    type: 'morning',
    start: '06:00',
    end: '12:00',
  },
  {
    id: 'tpl-afternoon',
    name: 'Ca chiều',
    type: 'afternoon',
    start: '13:00',
    end: '18:00',
  },
  {
    id: 'tpl-evening',
    name: 'Ca tối',
    type: 'evening',
    start: '18:00',
    end: '22:00',
  },
  {
    id: 'tpl-night',
    name: 'Ca đêm',
    type: 'night',
    start: '22:00',
    end: '06:00',
  },
  {
    id: 'tpl-office',
    name: 'Hành chính',
    type: 'office',
    start: '08:00',
    end: '17:00',
  },
]

export function sortTemplates(templates: ShiftTemplate[]): ShiftTemplate[] {
  return [...templates].sort(
    (a, b) => timeToMinutes(a.start) - timeToMinutes(b.start) || a.name.localeCompare(b.name),
  )
}

export function makeTemplate(input: TemplateInput): ShiftTemplate {
  return {
    id: makeId(),
    name: input.name.trim(),
    type: input.type,
    start: input.start,
    end: input.end,
  }
}

export function templateToShiftInput(template: ShiftTemplate, date: string): ShiftInput {
  return {
    date,
    name: template.name,
    type: template.type,
    start: template.start,
    end: template.end,
    rateOverride: null,
    note: '',
  }
}

export function isShiftType(value: unknown): value is ShiftType {
  return (
    value === 'morning' ||
    value === 'afternoon' ||
    value === 'evening' ||
    value === 'night' ||
    value === 'office' ||
    value === 'custom'
  )
}
