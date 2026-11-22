import dayjs from 'dayjs'
import type { Shift, ShiftType } from '../types'
import { makeId } from './backup'

const templates: {
  name: string
  type: ShiftType
  start: string
  end: string
}[] = [
  { name: 'Hành chính', type: 'office', start: '08:00', end: '17:00' },
  { name: 'Ca sáng', type: 'morning', start: '06:00', end: '12:00'},
  { name: 'Ca chiều', type: 'afternoon', start: '13:00', end: '18:00'},
  { name: 'Ca tối', type: 'evening', start: '18:00', end: '22:00'},
  { name: 'Ca đêm', type: 'night', start: '22:00', end: '06:00'},
]

export function createSampleShifts(month: string): Shift[] {
  const start = dayjs(`${month}-01`)
  const today = dayjs()
  const daysInMonth = start.daysInMonth()
  const maxDay =
    start.format('YYYY-MM') === today.format('YYYY-MM')
      ? Math.min(today.date(), daysInMonth)
      : Math.min(20, daysInMonth)

  const shifts: Shift[] = []
  const now = Date.now()
  for (let day = 1; day <= maxDay; day += 1) {
    const date = start.date(day).format('YYYY-MM-DD')
    const weekday = start.date(day).day()
    if (weekday === 0) continue
    const primary = templates[day % 2 === 0 ? 0 : 1]
    shifts.push({
      id: makeId(),
      date,
      name: primary.name,
      type: primary.type,
      start: primary.start,
      end: primary.end,
      rateOverride: null,
      note: '',
      createdAt: now,
      updatedAt: now,
    })
    if (weekday === 6) {
      const extra = templates[2]
      shifts.push({
        id: makeId(),
        date,
        name: extra.name,
        type: extra.type,
        start: extra.start,
        end: extra.end,
        rateOverride: null,
        note: 'Tăng ca cuối tuần',
        createdAt: now,
        updatedAt: now,
      })
    }
  }
  return shifts
}
