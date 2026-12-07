/**
 * Các hàm tính công / xuất báo cáo dùng chung cho bot Telegram.
 * File này không phụ thuộc trình duyệt hay SQLite để có thể kiểm thử độc lập.
 */

const numberFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const hourFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

export const DEFAULT_SETTINGS = {
  employeeName: '',
  companyName: '',
  currency: '₫',
  hourlyRate: 50000,
  overtimeEnabled: true,
  overtimeMultiplier: 1.5,
  standardHoursPerDay: 8,
  rounding: 'nearest_15',
}

const SHIFT_TYPES = [
  { value: 'morning', label: 'Ca sáng' },
  { value: 'afternoon', label: 'Ca chiều' },
  { value: 'evening', label: 'Ca tối' },
  { value: 'night', label: 'Ca đêm' },
  { value: 'office', label: 'Hành chính' },
  { value: 'custom', label: 'Khác' },
]

export function shiftTypeLabel(type) {
  return SHIFT_TYPES.find((item) => item.value === type)?.label ?? 'Khác'
}

export function timeToMinutes(time) {
  const [hour = '0', minute = '0'] = String(time).split(':')
  const h = Number(hour)
  const m = Number(minute)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  return Math.min(23, Math.max(0, h)) * 60 + Math.min(59, Math.max(0, m))
}

export function spanMinutes(start, end) {
  const diff = timeToMinutes(end) - timeToMinutes(start)
  return diff < 0 ? diff + 1440 : diff
}

export function roundMinutes(minutes, rule) {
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

export function shiftWorkedMinutes(shift, rounding) {
  return roundMinutes(spanMinutes(shift.start, shift.end), rounding)
}

/** Tính một ngày công, giờ vượt mốc chuẩn được tính tăng ca. */
export function computeDay(date, shifts, settings) {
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

  const calcShifts = sorted.map((shift) => {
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
    const overtimePayItem = overtimeEnabled ? Math.round((overtime / 60) * rate * multiplier) : 0

    workedMinutes += worked
    normalMinutes += normal
    overtimeMinutes += overtime
    basePay += normalPay
    overtimePay += overtimePayItem

    return {
      shift,
      rate,
      workedMinutes: worked,
      normalMinutes: normal,
      overtimeMinutes: overtime,
      normalPay,
      overtimePay: overtimePayItem,
      wage: normalPay + overtimePayItem,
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

export function computePeriod(shifts, settings) {
  const grouped = new Map()
  for (const shift of shifts) {
    const list = grouped.get(shift.date)
    if (list) list.push(shift)
    else grouped.set(shift.date, [shift])
  }

  const days = [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => computeDay(date, list, settings))

  return days.reduce(
    (acc, day) => ({
      days: [...acc.days, day],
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
      days: [],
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
}

export function formatClockShort(time) {
  const [h = '0', m = '0'] = String(time).split(':')
  const hour = Number(h)
  const minute = Number(m)
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return String(time)
  return minute === 0 ? `${hour}h` : `${hour}h${String(minute).padStart(2, '0')}`
}

export function formatHoursNumber(minutes) {
  return hourFormatter.format((Number.isFinite(minutes) ? minutes : 0) / 60)
}

export function formatMoney(value, currency = '₫') {
  const safe = Number.isFinite(value) ? value : 0
  const rounded = Math.round(safe)
  const sign = rounded < 0 ? '-' : ''
  return `${sign}${numberFormatter.format(Math.abs(rounded))} ${currency}`.trim()
}

export function formatMoneyCompact(value, currency = '₫') {
  const safe = Number.isFinite(value) ? value : 0
  return `${numberFormatter.format(Math.round(safe))}${currency}`.trim()
}

export function formatDate(date) {
  const [year, month, day] = String(date).split('-')
  return `${day}/${month}/${year}`
}

export function formatDateShort(date) {
  const [, month, day] = String(date).split('-')
  return `${day}/${month}`
}

export function weekday(date) {
  const [year, month, day] = String(date).split('-').map(Number)
  if (!year || !month || !day) return ''
  return ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(year, month - 1, day).getDay()]
}

export function monthLabel(month) {
  const [year, m] = String(month).split('-')
  return `Tháng ${m}/${year}`
}

export function isOvernight(start, end) {
  return timeToMinutes(end) < timeToMinutes(start)
}

export function clockEdge(start, end) {
  const overnight = isOvernight(start, end)
  return {
    time: end,
    label: overnight ? `${end} (+1)` : end,
    overnight,
  }
}

export function latestClockEnd(shifts) {
  let latest
  let latestEnd = Number.NEGATIVE_INFINITY
  for (const shift of shifts) {
    const end = timeToMinutes(shift.end) + (isOvernight(shift.start, shift.end) ? 1440 : 0)
    if (end > latestEnd) {
      latest = shift
      latestEnd = end
    }
  }
  return latest
}

/** Bảng công dạng tin nhắn, giống hệt chức năng "xuất text" trên giao diện. */
export function buildAttendanceText(shifts, settings, month) {
  const monthShifts = shifts.filter((shift) => shift.date.startsWith(`${month}-`))
  const summary = computePeriod(monthShifts, settings)

  if (summary.days.length === 0) {
    return `${monthLabel(month)} chưa có ngày công.`
  }

  const lines = []
  for (const day of summary.days) {
    day.shifts.forEach((item, index) => {
      const { shift } = item
      const suffix = isOvernight(shift.start, shift.end) ? ' (hôm sau)' : ''
      const body = `làm ${formatClockShort(shift.start)} về ${formatClockShort(shift.end)}${suffix}`
      lines.push(index === 0 ? `${formatDateShort(day.date)} ${body}` : `      ${body}`)
    })
  }

  lines.push('')
  lines.push(`Tổng giờ: ${formatHoursNumber(summary.workedMinutes)} giờ`)
  lines.push(`Tổng lương: ${formatMoneyCompact(summary.totalWage, settings.currency)}`)
  return lines.join('\n')
}

/**
 * Tin nhắn chấm công cuối ngày: các ca trong ngày + tổng ngày + lũy kế tháng.
 */
export function buildDailyAttendanceText(shifts, settings, date) {
  const dayShifts = shifts.filter((shift) => shift.date === date)
  const lines = []

  if (dayShifts.length === 0) {
    lines.push(`Hôm nay ${formatDateShort(date)} chưa có chấm công.`)
  } else {
    const summary = computePeriod(dayShifts, settings)
    const day = summary.days[0]
    day.shifts.forEach((item, index) => {
      const { shift } = item
      const suffix = isOvernight(shift.start, shift.end) ? ' (hôm sau)' : ''
      const body = `làm ${formatClockShort(shift.start)} về ${formatClockShort(shift.end)}${suffix}`
      lines.push(index === 0 ? `${formatDateShort(day.date)} ${body}` : `      ${body}`)
    })
    lines.push('')
    lines.push(`Tổng giờ: ${formatHoursNumber(summary.workedMinutes)} giờ`)
    lines.push(`Tổng lương: ${formatMoneyCompact(summary.totalWage, settings.currency)}`)
  }

  const month = date.slice(0, 7)
  const monthShifts = shifts.filter(
    (shift) => shift.date.startsWith(`${month}-`) && shift.date <= date,
  )
  const monthSummary = computePeriod(monthShifts, settings)
  if (monthSummary.workdays > 0) {
    lines.push('')
    lines.push(
      `Lũy kế tháng: ${monthSummary.workdays} ngày · ${formatHoursNumber(
        monthSummary.workedMinutes,
      )} giờ · ${formatMoneyCompact(monthSummary.totalWage, settings.currency)}`,
    )
  }

  return { title: `🔔 Chấm công ngày ${formatDate(date)}`, text: lines.join('\n') }
}

/** Tóm tắt bảng lương của một tháng. */
export function buildPayrollSummaryText(shifts, settings, month) {
  const monthShifts = shifts.filter((shift) => shift.date.startsWith(`${month}-`))
  const summary = computePeriod(monthShifts, settings)
  const lines = [`BẢNG LƯƠNG ${monthLabel(month).toUpperCase()}`]

  if (settings.employeeName) lines.push(`Nhân viên: ${settings.employeeName}`)
  if (settings.companyName) lines.push(`Đơn vị: ${settings.companyName}`)

  if (summary.workdays === 0) {
    lines.push('')
    lines.push('Tháng này chưa có ngày công.')
    return lines.join('\n')
  }

  const overtimeEnabled = settings.overtimeEnabled !== false
  lines.push('')
  lines.push(`Số ngày làm: ${summary.workdays}`)
  lines.push(`Số ca: ${summary.shiftCount}`)
  lines.push(`Tổng giờ: ${formatHoursNumber(summary.workedMinutes)} giờ`)
  if (overtimeEnabled) {
    lines.push(`Giờ thường: ${formatHoursNumber(summary.normalMinutes)} giờ`)
    lines.push(`Giờ tăng ca: ${formatHoursNumber(summary.overtimeMinutes)} giờ`)
    lines.push(`Lương thường: ${formatMoneyCompact(summary.basePay, settings.currency)}`)
    lines.push(`Lương tăng ca: ${formatMoneyCompact(summary.overtimePay, settings.currency)}`)
  }
  lines.push(`Tổng thu nhập: ${formatMoneyCompact(summary.totalWage, settings.currency)}`)
  return lines.join('\n')
}

export function buildPayrollDetailRows(shifts, settings, month) {
  const monthShifts = shifts.filter((shift) => shift.date.startsWith(`${month}-`))
  const summary = computePeriod(monthShifts, settings)
  return summary.days.flatMap((day) =>
    day.shifts.map((item) => {
      const edge = clockEdge(item.shift.start, item.shift.end)
      return {
        date: day.date,
        weekday: weekday(day.date),
        name: item.shift.name,
        type: shiftTypeLabel(item.shift.type),
        start: item.shift.start,
        end: edge.label,
        overnight: edge.overnight ? 'Có' : 'Không',
        workedHours: Number((item.workedMinutes / 60).toFixed(2)),
        normalHours: Number((item.normalMinutes / 60).toFixed(2)),
        overtimeHours: Number((item.overtimeMinutes / 60).toFixed(2)),
        wage: item.wage,
        note: item.shift.note ?? '',
      }
    }),
  )
}

function csvEscape(value) {
  const text = String(value ?? '')
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function buildPayrollCsv(shifts, settings, month) {
  const rows = buildPayrollDetailRows(shifts, settings, month)
  const header = [
    'Ngày',
    'Thứ',
    'Ca',
    'Loại ca',
    'Làm',
    'Về',
    'Qua đêm',
    'Giờ làm',
    'Giờ thường',
    'Giờ tăng ca',
    'Lương ca',
    'Ghi chú',
  ]
  const lines = [header.join(',')]
  for (const row of rows) {
    lines.push(
      [
        formatDate(row.date),
        row.weekday,
        row.name,
        row.type,
        row.start,
        row.end,
        row.overnight,
        row.workedHours,
        row.normalHours,
        row.overtimeHours,
        row.wage,
        row.note,
      ]
        .map(csvEscape)
        .join(','),
    )
  }
  return `\uFEFF${lines.join('\r\n')}`
}

export async function buildPayrollXlsx(shifts, settings, month) {
  const XLSX = await import('xlsx')
  const monthShifts = shifts.filter((shift) => shift.date.startsWith(`${month}-`))
  const summary = computePeriod(monthShifts, settings)
  const detailRows = buildPayrollDetailRows(shifts, settings, month)

  const summaryRows = summary.days.map((day) => {
    const first = day.shifts[0]?.shift
    const last = latestClockEnd(day.shifts.map((item) => item.shift))
    const lastEdge = last ? clockEdge(last.start, last.end) : null
    return [
      formatDate(day.date),
      weekday(day.date),
      day.shifts.length,
      first?.start ?? '',
      lastEdge?.label ?? '',
      day.shifts.some((item) => isOvernight(item.shift.start, item.shift.end)) ? 'Có' : 'Không',
      Number((day.normalMinutes / 60).toFixed(2)),
      Number((day.overtimeMinutes / 60).toFixed(2)),
      day.basePay + day.overtimePay,
      day.totalWage,
    ]
  })

  const info = [
    [`BẢNG LƯƠNG ${monthLabel(month).toUpperCase()}`],
    [settings.companyName || 'Chấm công & Lương'],
    [`Nhân viên: ${settings.employeeName || '—'}`],
    [`Lương/giờ: ${formatMoney(settings.hourlyRate, settings.currency)}`],
    [],
    ['Ngày', 'Thứ', 'Số ca', 'Làm', 'Về', 'Qua đêm', 'Giờ thường', 'Giờ tăng ca', 'Lương ca', 'Tổng ngày'],
    ...summaryRows,
    [],
    [
      'TỔNG CỘNG',
      '',
      summary.shiftCount,
      '',
      '',
      '',
      Number((summary.normalMinutes / 60).toFixed(2)),
      Number((summary.overtimeMinutes / 60).toFixed(2)),
      summary.basePay + summary.overtimePay,
      summary.totalWage,
    ],
    [],
    [
      `Số ngày làm: ${summary.workdays}`,
      `Tổng giờ: ${formatHoursNumber(summary.workedMinutes)}`,
      `Tổng thu nhập: ${formatMoneyCompact(summary.totalWage, settings.currency)}`,
    ],
  ]

  const detail = [
    [
      'Ngày',
      'Thứ',
      'Ca',
      'Loại ca',
      'Làm',
      'Về',
      'Qua đêm',
      'Giờ làm',
      'Giờ thường',
      'Giờ tăng ca',
      'Lương ca',
      'Ghi chú',
    ],
    ...detailRows.map((row) => [
      formatDate(row.date),
      row.weekday,
      row.name,
      row.type,
      row.start,
      row.end,
      row.overnight,
      row.workedHours,
      row.normalHours,
      row.overtimeHours,
      row.wage,
      row.note,
    ]),
  ]

  const workbook = XLSX.utils.book_new()
  const summarySheet = XLSX.utils.aoa_to_sheet(info)
  summarySheet['!cols'] = [
    { wch: 14 },
    { wch: 8 },
    { wch: 8 },
    { wch: 10 },
    { wch: 12 },
    { wch: 11 },
    { wch: 12 },
    { wch: 13 },
    { wch: 14 },
    { wch: 15 },
  ]
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Bảng lương')

  const detailSheet = XLSX.utils.aoa_to_sheet(detail)
  detailSheet['!cols'] = [
    { wch: 14 },
    { wch: 8 },
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 12 },
    { wch: 11 },
    { wch: 12 },
    { wch: 12 },
    { wch: 13 },
    { wch: 14 },
    { wch: 24 },
  ]
  XLSX.utils.book_append_sheet(workbook, detailSheet, 'Chi tiết ca')

  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
}

/** Chấp nhận 2026-12, 2026/12, 12/2026, 12-2026. */
export function parseMonthArg(value) {
  if (!value) return null
  const text = String(value).trim()
  let match = text.match(/^(\d{4})[-/.](\d{1,2})$/)
  if (match) {
    const month = Number(match[2])
    if (month >= 1 && month <= 12) return `${match[1]}-${String(month).padStart(2, '0')}`
    return null
  }
  match = text.match(/^(\d{1,2})[-/.](\d{4})$/)
  if (match) {
    const month = Number(match[1])
    if (month >= 1 && month <= 12) return `${match[2]}-${String(month).padStart(2, '0')}`
  }
  return null
}
