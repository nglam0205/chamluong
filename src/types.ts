export type ShiftType = 'morning' | 'afternoon' | 'evening' | 'night' | 'office' | 'custom'

export interface Shift {
  id: string
  date: string
  name: string
  type: ShiftType
  start: string
  end: string
  rateOverride?: number | null
  note?: string
  createdAt: number
  updatedAt: number
}

export type RoundingRule = 'none' | 'nearest_5' | 'nearest_10' | 'nearest_15' | 'up_15'

export interface ShiftTemplate {
  id: string
  name: string
  type: ShiftType
  start: string
  end: string
}

export interface TemplateInput {
  name: string
  type: ShiftType
  start: string
  end: string
}

export interface Settings {
  employeeName: string
  companyName: string
  currency: string
  hourlyRate: number
  overtimeEnabled: boolean
  overtimeMultiplier: number
  standardHoursPerDay: number
  rounding: RoundingRule
}

export interface ShiftCalc {
  shift: Shift
  rate: number
  workedMinutes: number
  normalMinutes: number
  overtimeMinutes: number
  normalPay: number
  overtimePay: number
  wage: number
}

export interface DayResult {
  date: string
  shifts: ShiftCalc[]
  workedMinutes: number
  normalMinutes: number
  overtimeMinutes: number
  basePay: number
  overtimePay: number
  totalWage: number
}

export interface PeriodSummary {
  days: DayResult[]
  shiftCount: number
  workdays: number
  workedMinutes: number
  normalMinutes: number
  overtimeMinutes: number
  basePay: number
  overtimePay: number
  totalWage: number
}

export interface ShiftInput {
  date: string
  name: string
  type: ShiftType
  start: string
  end: string
  rateOverride?: number | null
  note?: string
}

export interface BackupData {
  app: 'chamcong'
  version: 2
  exportedAt: string
  settings: Settings
  shifts: Shift[]
  templates: ShiftTemplate[]
}
