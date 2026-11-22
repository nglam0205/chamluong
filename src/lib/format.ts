import dayjs from 'dayjs'
import type { RoundingRule, ShiftType } from '../types'
import { shiftTypeMeta } from './calc'

export const MONTH_FORMAT = 'YYYY-MM'
export const DATE_FORMAT = 'YYYY-MM-DD'

const numberFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const hourFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

export function formatMoney(value: number, currency = '₫'): string {
  const safe = Number.isFinite(value) ? value : 0
  const rounded = Math.round(safe)
  const sign = rounded < 0 ? '-' : ''
  return `${sign}${numberFormatter.format(Math.abs(rounded))} ${currency}`.trim()
}

export function formatNumber(value: number): string {
  return numberFormatter.format(Number.isFinite(value) ? value : 0)
}

export function formatMoneyCompact(value: number, currency = '₫'): string {
  const safe = Number.isFinite(value) ? value : 0
  return `${numberFormatter.format(Math.round(safe))}${currency}`.trim()
}

export function formatHoursNumber(minutes: number): string {
  return hourFormatter.format((Number.isFinite(minutes) ? minutes : 0) / 60)
}

/** 510 -> "8,5 h" */
export function formatHours(minutes: number): string {
  return `${hourFormatter.format((Number.isFinite(minutes) ? minutes : 0) / 60)} h`
}

/** 510 -> "8h30" */
export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes))
  const h = Math.floor(safe / 60)
  const m = safe % 60
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`
}

export function formatDate(date: string): string {
  return dayjs(date).format('DD/MM/YYYY')
}

export function formatDateShort(date: string): string {
  return dayjs(date).format('DD/MM')
}

export function weekday(date: string): string {
  const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
  return labels[dayjs(date).day()]
}

export function dateToMonthKey(date: string): string {
  return date.slice(0, 7)
}

export function isDateInMonth(month: string, date: string): boolean {
  return date.startsWith(`${month}-`)
}

export function monthLabel(month: string): string {
  return `Tháng ${dayjs(`${month}-01`).format('MM/YYYY')}`
}

export function todayKey(): string {
  return dayjs().format(DATE_FORMAT)
}

export function currentMonth(): string {
  return dayjs().format(MONTH_FORMAT)
}

export function roundingLabel(rule: RoundingRule): string {
  switch (rule) {
    case 'nearest_5':
      return 'Gần nhất 5 phút'
    case 'nearest_10':
      return 'Gần nhất 10 phút'
    case 'nearest_15':
      return 'Gần nhất 15 phút'
    case 'up_15':
      return 'Lên 15 phút'
    default:
      return 'Không làm tròn'
  }
}

export function typeLabel(type: ShiftType): string {
  return shiftTypeMeta(type).label
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
