import dayjs from 'dayjs'
import type {
  BackupData,
  RoundingRule,
  Settings,
  Shift,
  ShiftTemplate,
  ShiftType,
} from '../types'
import { DEFAULT_SETTINGS, shiftTypeMeta } from './calc'
import { downloadBlob, todayKey } from './format'

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function toNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function normalizeSettings(value: unknown): Settings {
  const raw = isRecord(value) ? value : {}
  const rounding = typeof raw.rounding === 'string' ? raw.rounding : DEFAULT_SETTINGS.rounding
  const allowedRounding: RoundingRule[] = ['none', 'nearest_5', 'nearest_10', 'nearest_15', 'up_15']
  return {
    employeeName: typeof raw.employeeName === 'string' ? raw.employeeName : '',
    companyName: typeof raw.companyName === 'string' ? raw.companyName : '',
    currency: typeof raw.currency === 'string' && raw.currency ? raw.currency : DEFAULT_SETTINGS.currency,
    hourlyRate: Math.max(0, toNumber(raw.hourlyRate, DEFAULT_SETTINGS.hourlyRate)),
    overtimeEnabled:
      typeof raw.overtimeEnabled === 'boolean' ? raw.overtimeEnabled : true,
    overtimeMultiplier: Math.max(1, toNumber(raw.overtimeMultiplier, DEFAULT_SETTINGS.overtimeMultiplier)),
    standardHoursPerDay: Math.max(0, toNumber(raw.standardHoursPerDay, DEFAULT_SETTINGS.standardHoursPerDay)),
    rounding: allowedRounding.includes(rounding as RoundingRule)
      ? (rounding as RoundingRule)
      : DEFAULT_SETTINGS.rounding,
  }
}

export function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

function normalizeShift(value: unknown): Shift | null {
  if (!isRecord(value)) return null
  const date = typeof value.date === 'string' ? value.date : ''
  const start = typeof value.start === 'string' ? value.start : ''
  const end = typeof value.end === 'string' ? value.end : ''
  if (!DATE_RE.test(date) || !dayjs(date).isValid() || dayjs(date).format('YYYY-MM-DD') !== date) {
    return null
  }
  if (!TIME_RE.test(start) || !TIME_RE.test(end)) return null

  const typeValue = typeof value.type === 'string' ? value.type : 'custom'
  const validTypes: ShiftType[] = ['morning', 'afternoon', 'evening', 'night', 'office', 'custom']
  const type = validTypes.includes(typeValue as ShiftType) ? (typeValue as ShiftType) : 'custom'
  const rateOverride =
    value.rateOverride == null
      ? null
      : Math.max(0, toNumber(value.rateOverride, 0))

  const now = Date.now()
  return {
    id: typeof value.id === 'string' && value.id ? value.id : makeId(),
    date,
    name:
      typeof value.name === 'string' && value.name.trim()
        ? value.name.trim()
        : shiftTypeMeta(type).label,
    type,
    start,
    end,
    rateOverride,
    note: typeof value.note === 'string' ? value.note : '',
    createdAt: toNumber(value.createdAt, now),
    updatedAt: toNumber(value.updatedAt, now),
  }
}

function normalizeTemplate(value: unknown): ShiftTemplate | null {
  if (!isRecord(value)) return null
  const start = typeof value.start === 'string' ? value.start : ''
  const end = typeof value.end === 'string' ? value.end : ''
  if (!TIME_RE.test(start) || !TIME_RE.test(end) || start === end) return null
  const typeValue = typeof value.type === 'string' ? value.type : 'custom'
  const validTypes: ShiftType[] = ['morning', 'afternoon', 'evening', 'night', 'office', 'custom']
  const type = validTypes.includes(typeValue as ShiftType) ? (typeValue as ShiftType) : 'custom'
  return {
    id: typeof value.id === 'string' && value.id ? value.id : makeId(),
    name:
      typeof value.name === 'string' && value.name.trim()
        ? value.name.trim()
        : shiftTypeMeta(type).label,
    type,
    start,
    end,
  }
}

export function createBackup(
  settings: Settings,
  shifts: Shift[],
  templates: ShiftTemplate[],
): BackupData {
  return {
    app: 'chamcong',
    version: 2,
    exportedAt: new Date().toISOString(),
    settings,
    shifts,
    templates,
  }
}

export function exportBackup(
  settings: Settings,
  shifts: Shift[],
  templates: ShiftTemplate[],
): void {
  const data = createBackup(settings, shifts, templates)
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  downloadBlob(blob, `sao-luu-chamcong-${todayKey()}.json`)
}

export function parseBackupText(text: string): {
  settings: Settings
  shifts: Shift[]
  templates: ShiftTemplate[] | null
  skipped: number
} {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('File không phải JSON hợp lệ')
  }

  const rawShifts = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.shifts)
      ? parsed.shifts
      : null

  if (!rawShifts) throw new Error('Không tìm thấy danh sách ca làm trong file')

  const seen = new Set<string>()
  const shifts: Shift[] = []
  let skipped = 0
  for (const item of rawShifts) {
    const shift = normalizeShift(item)
    if (!shift) {
      skipped += 1
      continue
    }
    if (seen.has(shift.id)) shift.id = makeId()
    seen.add(shift.id)
    shifts.push(shift)
  }

  if (shifts.length === 0 && skipped > 0) {
    throw new Error('Không có ca làm hợp lệ trong file sao lưu')
  }

  shifts.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  const settings = normalizeSettings(isRecord(parsed) ? parsed.settings : undefined)

  const rawTemplates =
    isRecord(parsed) && Array.isArray(parsed.templates) ? parsed.templates : null
  let templates: ShiftTemplate[] | null = null
  if (rawTemplates) {
    const seenTemplateIds = new Set<string>()
    templates = []
    for (const item of rawTemplates) {
      const template = normalizeTemplate(item)
      if (!template) continue
      if (seenTemplateIds.has(template.id)) template.id = makeId()
      seenTemplateIds.add(template.id)
      templates.push(template)
    }
    templates.sort(
      (a, b) =>
        a.start.localeCompare(b.start) || a.name.localeCompare(b.name),
    )
  }

  return { settings, shifts, templates, skipped }
}
