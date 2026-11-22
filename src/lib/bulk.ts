import dayjs from 'dayjs'
import type {
  PeriodSummary,
  Settings,
  Shift,
  ShiftInput,
  ShiftTemplate,
  ShiftType,
} from '../types'
import { computePeriod, timeToMinutes } from './calc'
import { DATE_FORMAT } from './format'
import { templateToShiftInput } from './templates'

export const MAX_BULK_DAYS = 366
export const MAX_BULK_SHIFTS_PER_DAY = 10

export type BulkConflictMode = 'skip' | 'append' | 'overwrite'

export interface BulkEntry {
  date: string
  shifts: ShiftInput[]
}

export interface BulkPlan {
  entries: BulkEntry[]
  additions: ShiftInput[]
  deletions: Shift[]
  conflictDates: string[]
  skippedDates: string[]
  overwrittenDates: string[]
  duplicateDates: string[]
  generatedCount: number
  skippedShiftCount: number
  duplicateShiftCount: number
}

export interface BulkLeavePlan {
  dates: string[]
  deletions: Shift[]
  affectedDates: string[]
}

export interface BulkPreview extends BulkPlan {
  summary: PeriodSummary
  finalShiftCount: number
}

export const WEEKDAY_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: 'T2' },
  { value: 2, label: 'T3' },
  { value: 3, label: 'T4' },
  { value: 4, label: 'T5' },
  { value: 5, label: 'T6' },
  { value: 6, label: 'T7' },
  { value: 0, label: 'CN' },
]

function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = dayjs(value)
  return parsed.isValid() && parsed.format(DATE_FORMAT) === value
}

export function normalizeDateKey(value: string): string {
  return dayjs(value).format(DATE_FORMAT)
}

export function datesInRange(start: string, end: string): string[] {
  if (!isDateKey(start) || !isDateKey(end)) {
    throw new Error('Khoảng ngày không hợp lệ')
  }
  let first = dayjs(start)
  let last = dayjs(end)
  if (last.isBefore(first, 'day')) [first, last] = [last, first]
  const days = last.diff(first, 'day') + 1
  if (days > MAX_BULK_DAYS) {
    throw new Error(`Chỉ hỗ trợ tối đa ${MAX_BULK_DAYS} ngày mỗi lần`)
  }
  return Array.from({ length: days }, (_, index) =>
    first.add(index, 'day').format(DATE_FORMAT),
  )
}

export function filterWeekdays(dates: string[], weekdays: number[]): string[] {
  const allowed = new Set(weekdays)
  if (allowed.size === 0) return []
  return dates.filter((date) => allowed.has(dayjs(date).day()))
}

export function sortBulkDates(dates: string[]): string[] {
  return [...new Set(dates.filter(isDateKey))].sort()
}

function shiftTimeKey(shift: { start: string; end: string }): string {
  return `${shift.start}-${shift.end}`
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export function validateBulkShifts(shifts: ShiftInput[]): string[] {
  const errors: string[] = []
  if (shifts.length === 0) errors.push('Chưa có ca làm')
  if (shifts.length > MAX_BULK_SHIFTS_PER_DAY) {
    errors.push(`Tối đa ${MAX_BULK_SHIFTS_PER_DAY} ca mỗi ngày`)
  }
  const seen = new Set<string>()
  for (const shift of shifts) {
    if (!TIME_RE.test(shift.start) || !TIME_RE.test(shift.end)) {
      errors.push('Giờ làm không hợp lệ')
      continue
    }
    if (shift.start === shift.end) {
      errors.push('Giờ vào và giờ ra trùng nhau')
      continue
    }
    const key = shiftTimeKey(shift)
    if (seen.has(key)) errors.push(`Ca ${shift.start}–${shift.end} bị trùng giờ`)
    seen.add(key)
  }
  return errors
}

export function entriesFromTemplates(
  dates: string[],
  templates: ShiftTemplate[],
): BulkEntry[] {
  const orderedTemplates = [...templates].sort(
    (a, b) => timeToMinutes(a.start) - timeToMinutes(b.start) || a.name.localeCompare(b.name),
  )
  if (orderedTemplates.length === 0) return []
  return sortBulkDates(dates).map((date) => ({
    date,
    shifts: orderedTemplates.map((template) => templateToShiftInput(template, date)),
  }))
}

export function shiftToBulkInput(shift: Shift, date: string): ShiftInput {
  return {
    date,
    name: shift.name,
    type: shift.type,
    start: shift.start,
    end: shift.end,
    rateOverride: shift.rateOverride ?? null,
    note: shift.note ?? '',
  }
}

export function entriesFromShifts(dates: string[], source: Shift[]): BulkEntry[] {
  const ordered = [...source].sort(
    (a, b) => timeToMinutes(a.start) - timeToMinutes(b.start),
  )
  if (ordered.length === 0) return []
  return sortBulkDates(dates).map((date) => ({
    date,
    shifts: ordered.map((shift) => shiftToBulkInput(shift, date)),
  }))
}

export function normalizeBulkEntries(entries: BulkEntry[]): BulkEntry[] {
  const byDate = new Map<string, ShiftInput[]>()
  for (const entry of entries) {
    if (!isDateKey(entry.date)) continue
    const list = byDate.get(entry.date) ?? []
    list.push(
      ...entry.shifts.filter(
        (shift) =>
          /^([01]\d|2[0-3]):[0-5]\d$/.test(shift.start) &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(shift.end) &&
          shift.start !== shift.end,
      ),
    )
    byDate.set(entry.date, list)
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, shifts]) => {
      const seen = new Set<string>()
      const normalized = shifts
        .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))
        .map((shift) => ({
          ...shift,
          name: shift.name.trim() || 'Ca làm',
          type: (shift.type || 'custom') as ShiftType,
          rateOverride:
            shift.rateOverride == null ? null : Math.max(0, Number(shift.rateOverride) || 0),
          note: shift.note?.trim() ?? '',
        }))
        .filter((shift) => {
          const key = shiftTimeKey(shift)
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
        .slice(0, MAX_BULK_SHIFTS_PER_DAY)
      return { date, shifts: normalized }
    })
    .filter((entry) => entry.shifts.length > 0)
}

export function entriesFromInputs(dates: string[], inputs: ShiftInput[]): BulkEntry[] {
  const ordered = [...inputs].sort(
    (a, b) => timeToMinutes(a.start) - timeToMinutes(b.start) || a.name.localeCompare(b.name),
  )
  if (ordered.length === 0) return []
  return sortBulkDates(dates).map((date) => ({
    date,
    shifts: ordered.map((input) => ({ ...input, date })),
  }))
}

function groupExisting(shifts: Shift[]): Map<string, Shift[]> {
  const map = new Map<string, Shift[]>()
  for (const shift of shifts) {
    const list = map.get(shift.date)
    if (list) list.push(shift)
    else map.set(shift.date, [shift])
  }
  return map
}

export function planBulkApply(
  entries: BulkEntry[],
  existingShifts: Shift[],
  conflictMode: BulkConflictMode,
): BulkPlan {
  const normalized = normalizeBulkEntries(entries)
  const existingByDate = groupExisting(existingShifts)
  const additions: ShiftInput[] = []
  const deletions: Shift[] = []
  const conflictDates: string[] = []
  const skippedDates: string[] = []
  const overwrittenDates: string[] = []
  const duplicateDates = new Set<string>()
  let skippedShiftCount = 0
  let duplicateShiftCount = 0

  // Ca trùng giờ ngay trong danh sách nhập (đã bị loại lúc chuẩn hoá)
  const inputCountByDate = new Map<string, number>()
  for (const entry of entries) {
    inputCountByDate.set(entry.date, (inputCountByDate.get(entry.date) ?? 0) + entry.shifts.length)
  }
  for (const entry of normalized) {
    const dropped = (inputCountByDate.get(entry.date) ?? 0) - entry.shifts.length
    if (dropped > 0) {
      duplicateShiftCount += dropped
      duplicateDates.add(entry.date)
    }
  }

  for (const entry of normalized) {
    const existing = existingByDate.get(entry.date) ?? []
    const hasConflict = existing.length > 0
    if (hasConflict) conflictDates.push(entry.date)

    if (hasConflict && conflictMode === 'skip') {
      skippedDates.push(entry.date)
      skippedShiftCount += existing.length
      continue
    }

    if (hasConflict && conflictMode === 'overwrite') {
      overwrittenDates.push(entry.date)
      deletions.push(...existing)
      additions.push(...entry.shifts)
      continue
    }

    // Chế độ thêm tiếp: loại bỏ những ca trùng giờ với ca đã có trong ngày
    const seenTimes = new Set(existing.map(shiftTimeKey))
    const fresh = entry.shifts.filter((shift) => {
      const key = shiftTimeKey(shift)
      if (seenTimes.has(key)) {
        duplicateShiftCount += 1
        return false
      }
      seenTimes.add(key)
      return true
    })
    if (fresh.length < entry.shifts.length) duplicateDates.add(entry.date)
    additions.push(...fresh)
  }

  return {
    entries: normalized,
    additions,
    deletions,
    conflictDates,
    skippedDates,
    overwrittenDates,
    duplicateDates: [...duplicateDates].sort(),
    generatedCount: additions.length,
    skippedShiftCount,
    duplicateShiftCount,
  }
}

export function planBulkLeave(
  dates: string[],
  existingShifts: Shift[],
): BulkLeavePlan {
  const existingByDate = groupExisting(existingShifts)
  const targetDates = sortBulkDates(dates)
  const deletions: Shift[] = []
  const affectedDates: string[] = []
  for (const date of targetDates) {
    const existing = existingByDate.get(date) ?? []
    if (existing.length === 0) continue
    affectedDates.push(date)
    deletions.push(...existing)
  }
  return { dates: targetDates, deletions, affectedDates }
}

function previewShift(date: string, input: ShiftInput, index: number): Shift {
  return {
    id: `preview-${date}-${index}`,
    ...input,
    rateOverride: input.rateOverride ?? null,
    note: input.note ?? '',
    createdAt: 0,
    updatedAt: 0,
  }
}

export function previewBulkApply(
  entries: BulkEntry[],
  existingShifts: Shift[],
  settings: Settings,
  conflictMode: BulkConflictMode,
): BulkPreview {
  const plan = planBulkApply(entries, existingShifts, conflictMode)
  const existingByDate = groupExisting(existingShifts)
  const additionsByDate = groupExisting(
    plan.additions.map((input, index) => previewShift(input.date, input, index)),
  )
  const finalShifts: Shift[] = []

  for (const entry of plan.entries) {
    const existing = existingByDate.get(entry.date) ?? []
    if (existing.length > 0 && conflictMode === 'skip') {
      finalShifts.push(...existing)
      continue
    }
    if (existing.length > 0 && conflictMode === 'append') finalShifts.push(...existing)
    finalShifts.push(...(additionsByDate.get(entry.date) ?? []))
  }

  return {
    ...plan,
    summary: computePeriod(finalShifts, settings),
    finalShiftCount: finalShifts.length,
  }
}

export function summarizeConflictDates(
  dates: string[],
  existingShifts: Shift[],
): { conflictDates: string[]; conflictShiftCount: number } {
  const existingByDate = groupExisting(existingShifts)
  const conflictDates = sortBulkDates(dates).filter(
    (date) => (existingByDate.get(date)?.length ?? 0) > 0,
  )
  return {
    conflictDates,
    conflictShiftCount: conflictDates.reduce(
      (total, date) => total + (existingByDate.get(date)?.length ?? 0),
      0,
    ),
  }
}
