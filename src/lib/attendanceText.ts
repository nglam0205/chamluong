import dayjs from 'dayjs'
import type { Settings, Shift } from '../types'
import { computePeriod, timeToMinutes } from './calc'
import { formatHoursNumber, formatMoneyCompact } from './format'
import { formatClockShort } from './time'

export function buildAttendanceText(
  shifts: Shift[],
  settings: Settings,
  month: string,
): string {
  const monthShifts = shifts.filter((shift) => shift.date.startsWith(month))
  const summary = computePeriod(monthShifts, settings)

  if (summary.days.length === 0) {
    return `Tháng ${dayjs(`${month}-01`).format('MM/YYYY')} chưa có ngày công.`
  }

  const lines: string[] = []

  for (const day of summary.days) {
    day.shifts.forEach((item, index) => {
      const { shift } = item
      const overnight = timeToMinutes(shift.end) < timeToMinutes(shift.start)
      const suffix = overnight ? ' (hôm sau)' : ''
      const body = `làm ${formatClockShort(shift.start)} về ${formatClockShort(shift.end)}${suffix}`
      lines.push(
        index === 0
          ? `${dayjs(day.date).format('DD/MM')} ${body}`
          : `      ${body}`,
      )
    })
  }

  lines.push('')
  lines.push(`Tổng giờ: ${formatHoursNumber(summary.workedMinutes)} giờ`)
  lines.push(`Tổng lương: ${formatMoneyCompact(summary.totalWage, settings.currency)}`)

  return lines.join('\n')
}
