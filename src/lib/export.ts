import { computePeriod, shiftTypeMeta } from './calc'
import { formatDate, formatHours, weekday } from './format'
import type { PeriodSummary, Settings, Shift } from '../types'

interface DetailRow {
  date: string
  weekday: string
  name: string
  type: string
  start: string
  end: string
  workedMinutes: number
  normalMinutes: number
  overtimeMinutes: number
  wage: number
  note: string
}

function buildDetailRows(shifts: Shift[], settings: Settings): DetailRow[] {
  const summary = computePeriod(shifts, settings)
  return summary.days.flatMap((day) =>
    day.shifts.map((item) => ({
      date: day.date,
      weekday: weekday(day.date),
      name: item.shift.name,
      type: shiftTypeMeta(item.shift.type).label,
      start: item.shift.start,
      end: item.shift.end,
      workedMinutes: item.workedMinutes,
      normalMinutes: item.normalMinutes,
      overtimeMinutes: item.overtimeMinutes,
      wage: item.wage,
      note: item.shift.note ?? '',
    })),
  )
}

function csvEscape(value: string | number): string {
  const text = String(value)
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function exportCsv(shifts: Shift[], settings: Settings, filename: string): void {
  const rows = buildDetailRows(shifts, settings)
  const showOvertime = settings.overtimeEnabled !== false
  const header = [
    'Ngày',
    'Thứ',
    'Ca',
    'Loại ca',
    'Bắt đầu',
    'Kết thúc',
    'Giờ làm',
    'Giờ thường',
    ...(showOvertime ? ['Giờ tăng ca'] : []),
    'Lương ca',
    'Ghi chú',
  ]
  const lines = [
    header.join(','),
    ...rows.map((row) =>
      [
        formatDate(row.date),
        row.weekday,
        row.name,
        row.type,
        row.start,
        row.end,
        (row.workedMinutes / 60).toFixed(2),
        (row.normalMinutes / 60).toFixed(2),
        ...(showOvertime ? [(row.overtimeMinutes / 60).toFixed(2)] : []),
        row.wage,
        row.note,
      ]
        .map(csvEscape)
        .join(','),
    ),
  ]
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export async function buildPayrollWorkbook(
  summary: PeriodSummary,
  settings: Settings,
  periodLabel: string,
) {
  const XLSX = await import('xlsx')
  const workbook = XLSX.utils.book_new()

  const showOvertime = settings.overtimeEnabled !== false
  const info: (string | number)[][] = [
    ['BẢNG LƯƠNG'],
    [settings.companyName || 'Chấm công & Lương'],
    [`Kỳ lương: ${periodLabel}`],
    [`Nhân viên: ${settings.employeeName || '—'}`],
    [
      `Lương/giờ: ${settings.hourlyRate}`,
      ...(showOvertime ? [`Hệ số tăng ca: ${settings.overtimeMultiplier}`] : []),
    ],
    [],
    ['Ngày', 'Thứ', 'Số ca', 'Giờ thường', ...(showOvertime ? ['Giờ tăng ca'] : []), 'Lương ca', 'Tổng ngày'],
  ]

  for (const day of summary.days) {
    info.push([
      formatDate(day.date),
      weekday(day.date),
      day.shifts.length,
      Number((day.normalMinutes / 60).toFixed(2)),
      ...(showOvertime ? [Number((day.overtimeMinutes / 60).toFixed(2))] : []),
      day.basePay + day.overtimePay,
      day.totalWage,
    ])
  }

  info.push([])
  info.push([
    'TỔNG CỘNG',
    '',
    summary.shiftCount,
    Number((summary.normalMinutes / 60).toFixed(2)),
    ...(showOvertime ? [Number((summary.overtimeMinutes / 60).toFixed(2))] : []),
    summary.basePay + summary.overtimePay,
    summary.totalWage,
  ])
  info.push([])
  info.push([`Số ngày làm: ${summary.workdays}`, `Tổng giờ: ${formatHours(summary.workedMinutes)}`])
  info.push(showOvertime ? [`Giờ tăng ca: ${formatHours(summary.overtimeMinutes)}`, `Tổng thu nhập: ${summary.totalWage} ${settings.currency}`] : [`Tổng thu nhập: ${summary.totalWage} ${settings.currency}`])

  const sheet = XLSX.utils.aoa_to_sheet(info)
  sheet['!cols'] = [
    { wch: 14 },
    { wch: 8 },
    { wch: 8 },
    { wch: 12 },
    ...(showOvertime ? [{ wch: 13 }] : []),
    { wch: 14 },
    { wch: 15 },
  ]
  XLSX.utils.book_append_sheet(workbook, sheet, 'Bảng lương')

  const detail = buildDetailRows(
    summary.days.flatMap((day) => day.shifts.map((item) => item.shift)),
    settings,
  )
  const detailRows = [
    [
      'Ngày',
      'Thứ',
      'Ca',
      'Loại ca',
      'Bắt đầu',
      'Kết thúc',
      'Giờ làm',
      'Giờ thường',
      ...(showOvertime ? ['Giờ tăng ca'] : []),
      'Lương ca',
      'Ghi chú',
    ],
    ...detail.map((row) => [
      formatDate(row.date),
      row.weekday,
      row.name,
      row.type,
      row.start,
      row.end,
      Number((row.workedMinutes / 60).toFixed(2)),
      Number((row.normalMinutes / 60).toFixed(2)),
      ...(showOvertime ? [Number((row.overtimeMinutes / 60).toFixed(2))] : []),
      row.wage,
      row.note,
    ]),
  ]
  const detailSheet = XLSX.utils.aoa_to_sheet(detailRows)
  detailSheet['!cols'] = [
    { wch: 14 },
    { wch: 8 },
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    ...(showOvertime ? [{ wch: 12 }] : []),
    { wch: 12 },
    { wch: 24 },
  ]
  XLSX.utils.book_append_sheet(workbook, detailSheet, 'Chi tiết ca')

  return workbook
}

export async function exportXlsx(
  summary: PeriodSummary,
  settings: Settings,
  periodLabel: string,
  filename: string,
): Promise<void> {
  const workbook = await buildPayrollWorkbook(summary, settings, periodLabel)
  const XLSX = await import('xlsx')
  XLSX.writeFile(workbook, filename)
}

function nextFrame(): Promise<void> {
  if (typeof requestAnimationFrame !== 'function') return Promise.resolve()
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}

export async function exportPng(node: HTMLElement, filename: string): Promise<void> {
  const { toPng } = await import('html-to-image')

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined)
  }
  await nextFrame()

  const width = Math.round(
    Math.max(node.offsetWidth || 0, node.clientWidth || 0, node.scrollWidth || 0),
  )
  const height = Math.round(
    Math.max(node.offsetHeight || 0, node.clientHeight || 0, node.scrollHeight || 0),
  )
  if (width <= 0 || height <= 0) {
    throw new Error('Không xác định được kích thước bảng lương để xuất ảnh')
  }

  const dataUrl = await toPng(node, {
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    cacheBust: true,
    skipFonts: true,
    width,
    height,
    style: {
      position: 'static',
      left: 'auto',
      top: 'auto',
      margin: '0',
      transform: 'none',
      width: `${width}px`,
      height: `${height}px`,
      overflow: 'visible',
    },
  })
  if (!dataUrl.startsWith('data:image/png')) {
    throw new Error('Không tạo được dữ liệu ảnh PNG')
  }
  const response = await fetch(dataUrl)
  const blob = await response.blob()
  if (blob.size === 0) throw new Error('Ảnh PNG tạo ra bị rỗng')
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function printPayroll(): void {
  window.print()
}
