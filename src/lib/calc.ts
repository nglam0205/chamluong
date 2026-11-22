import type {
  DayResult,
  PeriodSummary,
  RoundingRule,
  Settings,
  Shift,
  ShiftCalc,
  ShiftType,
} from '../types'

export const DEFAULT_SETTINGS: Settings = {
  employeeName: '',
  companyName: '',
  currency: '₫',
  hourlyRate: 50000,
  overtimeEnabled: true,
  overtimeMultiplier: 1.5,
  standardHoursPerDay: 8,
  rounding: 'nearest_15',
}

export const ROUNDING_OPTIONS: { value: RoundingRule; label: string }[] = [
  { value: 'none', label: 'Không làm tròn' },
  { value: 'nearest_5', label: 'Gần nhất 5 phút' },
  { value: 'nearest_10', label: 'Gần nhất 10 phút' },
  { value: 'nearest_15', label: 'Gần nhất 15 phút' },
  { value: 'up_15', label: 'Làm tròn lên 15 phút' },
]

export const SHIFT_TYPES: { value: ShiftType; label: string; color: string }[] = [
  { value: 'morning', label: 'Ca sáng', color: '#1677ff' },
  { value: 'afternoon', label: 'Ca chiều', color: '#fa8c16' },
  { value: 'evening', label: 'Ca tối', color: '#722ed1' },
  { value: 'night', label: 'Ca đêm', color: '#1d39c4' },
  { value: 'office', label: 'Hành chính', color: '#52c41a' },
  { value: 'custom', label: 'Khác', color: '#8c8c8c' },
]

export interface ShiftPreset {
  key: string
  label: string
  name: string
  type: ShiftType
  start: string
  end: string
}

export const SHIFT_PRESETS: ShiftPreset[] = [
  {
    key: 'morning',
    label: 'Sáng 06:00–12:00',
    name: 'Ca sáng',
    type: 'morning',
    start: '06:00',
    end: '12:00',
  },
  {
    key: 'afternoon',
    label: 'Chiều 13:00–18:00',
    name: 'Ca chiều',
    type: 'afternoon',
    start: '13:00',
    end: '18:00',
  },
  {
    key: 'evening',
    label: 'Tối 18:00–22:00',
    name: 'Ca tối',
    type: 'evening',
    start: '18:00',
    end: '22:00',
  },
  {
    key: 'night',
    label: 'Đêm 22:00–06:00',
    name: 'Ca đêm',
    type: 'night',
    start: '22:00',
    end: '06:00',
  },
  {
    key: 'office',
    label: 'Hành chính 08:00–17:00',
    name: 'Hành chính',
    type: 'office',
    start: '08:00',
    end: '17:00',
  },
]

export function shiftTypeMeta(type: ShiftType) {
  return SHIFT_TYPES.find((item) => item.value === type) ?? SHIFT_TYPES[SHIFT_TYPES.length - 1]
}

export function timeToMinutes(time: string): number {
  const [hour = '0', minute = '0'] = time.split(':')
  const h = Number(hour)
  const m = Number(minute)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  return Math.min(23, Math.max(0, h)) * 60 + Math.min(59, Math.max(0, m))
}

export function minutesToTime(minutes: number): string {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440
  const h = Math.floor(normalized / 60)
  const m = normalized % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Số phút giữa 2 mốc giờ. Ca qua đêm tự cộng thêm 24h. */
export function spanMinutes(start: string, end: string): number {
  const diff = timeToMinutes(end) - timeToMinutes(start)
  return diff < 0 ? diff + 1440 : diff
}

export function roundMinutes(minutes: number, rule: RoundingRule): number {
  if (minutes <= 0) return 0
  switch (rule) {
    case 'nearest_5':
      return Math.round(minutes / 5) * 5
    case 'nearest_10':
      return Math.round(minutes / 10) * 10
    case 'nearest_15':
      return Math.round(minutes / 15) * 15
    case 'up_15':
      return Math.ceil(minutes / 15) * 15
    default:
      return Math.round(minutes)
  }
}

/** Thời gian làm việc thực tế của 1 ca (đã làm tròn). */
export function shiftWorkedMinutes(shift: Shift, rounding: RoundingRule): number {
  return roundMinutes(spanMinutes(shift.start, shift.end), rounding)
}

/**
 * Tính 1 ngày công. Giờ vượt mức chuẩn/ngày được tính tăng ca,
 * phân bổ theo thứ tự ca (ca bắt đầu sớm trước).
 */
export function computeDay(date: string, shifts: Shift[], settings: Settings): DayResult {
  const sorted = [...shifts].sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))
  const overtimeEnabled = settings.overtimeEnabled !== false
  const threshold = overtimeEnabled ? Math.max(0, settings.standardHoursPerDay) * 60 : 0
  const multiplier = overtimeEnabled ? Math.max(1, settings.overtimeMultiplier) : 1
  let normalUsed = 0
  let workedMinutes = 0
  let normalMinutes = 0
  let overtimeMinutes = 0
  let basePay = 0
  let overtimePay = 0

  const calcShifts: ShiftCalc[] = sorted.map((shift) => {
    const worked = shiftWorkedMinutes(shift, settings.rounding)
    const rate =
      shift.rateOverride != null && Number.isFinite(shift.rateOverride) && shift.rateOverride >= 0
        ? shift.rateOverride
        : settings.hourlyRate
    const normal = overtimeEnabled
      ? Math.min(worked, Math.max(0, threshold - normalUsed))
      : worked
    const overtime = overtimeEnabled ? Math.max(0, worked - normal) : 0
    normalUsed += normal

    const normalPay = Math.round((normal / 60) * rate)
    const otPay = overtimeEnabled ? Math.round((overtime / 60) * rate * multiplier) : 0

    workedMinutes += worked
    normalMinutes += normal
    overtimeMinutes += overtime
    basePay += normalPay
    overtimePay += otPay

    return {
      shift,
      rate,
      workedMinutes: worked,
      normalMinutes: normal,
      overtimeMinutes: overtime,
      normalPay,
      overtimePay,
      wage: normalPay + overtimePay,
    }
  })

  return {
    date,
    shifts: calcShifts,
    workedMinutes,
    normalMinutes,
    overtimeMinutes,
    basePay,
    overtimePay,
    totalWage: basePay + overtimePay,
  }
}

export function groupShiftsByDate(shifts: Shift[]): Map<string, Shift[]> {
  const map = new Map<string, Shift[]>()
  for (const shift of shifts) {
    const list = map.get(shift.date)
    if (list) list.push(shift)
    else map.set(shift.date, [shift])
  }
  for (const list of map.values()) {
    list.sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))
  }
  return map
}

export function computePeriod(shifts: Shift[], settings: Settings): PeriodSummary {
  const grouped = groupShiftsByDate(shifts)
  const days = [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => computeDay(date, list, settings))

  return summarizeDays(days)
}

export function summarizeDays(days: DayResult[]): PeriodSummary {
  const totals = days.reduce(
    (acc, day) => ({
      shiftCount: acc.shiftCount + day.shifts.length,
      workdays: acc.workdays + 1,
      workedMinutes: acc.workedMinutes + day.workedMinutes,
      normalMinutes: acc.normalMinutes + day.normalMinutes,
      overtimeMinutes: acc.overtimeMinutes + day.overtimeMinutes,
      basePay: acc.basePay + day.basePay,
      overtimePay: acc.overtimePay + day.overtimePay,
      totalWage: acc.totalWage + day.totalWage,
    }),
    {
      shiftCount: 0,
      workdays: 0,
      workedMinutes: 0,
      normalMinutes: 0,
      overtimeMinutes: 0,
      basePay: 0,
      overtimePay: 0,
      totalWage: 0,
    },
  )

  return { ...totals, days }
}
