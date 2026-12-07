import { computePeriod, shiftTypeMeta } from './calc'
import { formatDate, formatHours, formatMoney, weekday } from './format'
import { clockEdge, isNightShift, isOvernight, latestClockEnd } from './time'
import type { PeriodSummary, Settings, Shift } from '../types'

interface DetailRow {
  date: string
  weekday: string
  name: string
  type: string
  start: string
  end: string
  overnight: boolean
  workedMinutes: number
  normalMinutes: number
  overtimeMinutes: number
  wage: number
  note: string
}

interface SummaryRow {
  date: string
  weekday: string
  shiftCount: number
  start: string
  end: string
  overnight: boolean
  normalMinutes: number
  overtimeMinutes: number
  wage: number
  total: number
}

export type ExportColumnKey =
  | 'date'
  | 'weekday'
  | 'name'
  | 'type'
  | 'shiftCount'
  | 'start'
  | 'end'
  | 'overnight'
  | 'worked'
  | 'normal'
  | 'overtime'
  | 'wage'
  | 'total'
  | 'note'

export interface ExportColumnOption {
  key: ExportColumnKey
  label: string
  group: 'info' | 'time' | 'pay'
  /** Cột chỉ có ý nghĩa khi chức năng tăng ca đang bật. */
  requiresOvertime?: boolean
}

/**
 * Danh sách cột cho phép chọn khi xuất báo cáo.
 * "Làm" và "Về" là giờ bắt đầu / kết thúc ca — tương ứng cách ghi trong bảng công.
 */
export const EXPORT_COLUMNS: ExportColumnOption[] = [
  { key: 'date', label: 'Ngày', group: 'info' },
  { key: 'weekday', label: 'Thứ', group: 'info' },
  { key: 'name', label: 'Ca', group: 'info' },
  { key: 'type', label: 'Loại ca', group: 'info' },
  { key: 'shiftCount', label: 'Số ca', group: 'info' },
  { key: 'start', label: 'Làm', group: 'time' },
  { key: 'end', label: 'Về', group: 'time' },
  { key: 'overnight', label: 'Qua đêm', group: 'time' },
  { key: 'worked', label: 'Giờ làm', group: 'time' },
  { key: 'normal', label: 'Giờ thường', group: 'time' },
  { key: 'overtime', label: 'Giờ tăng ca', group: 'time', requiresOvertime: true },
  { key: 'wage', label: 'Lương ca', group: 'pay' },
  { key: 'total', label: 'Tổng ngày', group: 'pay' },
  { key: 'note', label: 'Ghi chú', group: 'pay' },
]

export const EXPORT_COLUMN_GROUPS: {
  key: 'info' | 'time' | 'pay'
  label: string
  columns: ExportColumnOption[]
}[] = [
  {
    key: 'info',
    label: 'Thông tin chung',
    columns: EXPORT_COLUMNS.filter((column) => column.group === 'info'),
  },
  {
    key: 'time',
    label: 'Giờ giấc',
    columns: EXPORT_COLUMNS.filter((column) => column.group === 'time'),
  },
  {
    key: 'pay',
    label: 'Lương & ghi chú',
    columns: EXPORT_COLUMNS.filter((column) => column.group === 'pay'),
  },
]

export const EXPORT_COLUMN_LABELS = Object.fromEntries(
  EXPORT_COLUMNS.map((column) => [column.key, column.label]),
) as Record<ExportColumnKey, string>

export type ExportColumnSelection = Record<ExportColumnKey, boolean>

export function defaultExportSelection(settings: Settings): ExportColumnSelection {
  const showOvertime = settings.overtimeEnabled !== false
  return {
    date: true,
    weekday: true,
    name: true,
    type: true,
    shiftCount: true,
    start: true,
    end: true,
    overnight: true,
    worked: true,
    normal: true,
    overtime: showOvertime,
    wage: true,
    total: true,
    note: true,
  }
}

export function normalizeExportSelection(
  selection: Partial<ExportColumnSelection> | undefined,
  settings: Settings,
): ExportColumnSelection {
  const defaults = defaultExportSelection(settings)
  const showOvertime = settings.overtimeEnabled !== false
  const next: ExportColumnSelection = { ...defaults }

  for (const column of EXPORT_COLUMNS) {
    if (column.requiresOvertime && !showOvertime) {
      next[column.key] = false
      continue
    }
    if (typeof selection?.[column.key] === 'boolean') {
      next[column.key] = Boolean(selection[column.key])
    }
  }

  // Ngày là cột neo của báo cáo — luôn giữ để dòng tổng cộng luôn có nhãn.
  next.date = true
  return next
}

export function selectAllExportColumns(settings: Settings): ExportColumnSelection {
  const all = Object.fromEntries(
    EXPORT_COLUMNS.map((column) => [column.key, true]),
  ) as Partial<ExportColumnSelection>
  return normalizeExportSelection(all, settings)
}

export function clearExportColumns(settings: Settings): ExportColumnSelection {
  const none = Object.fromEntries(
    EXPORT_COLUMNS.map((column) => [column.key, false]),
  ) as Partial<ExportColumnSelection>
  return normalizeExportSelection(none, settings)
}

/** Cột hiển thị trên sheet "Bảng lương" (tổng hợp theo ngày). */
export const SUMMARY_COLUMN_KEYS: ExportColumnKey[] = [
  'date',
  'weekday',
  'shiftCount',
  'start',
  'end',
  'overnight',
  'normal',
  'overtime',
  'wage',
  'total',
]

/** Cột hiển thị trên sheet "Chi tiết ca" và file CSV. */
export const DETAIL_COLUMN_KEYS: ExportColumnKey[] = [
  'date',
  'weekday',
  'name',
  'type',
  'start',
  'end',
  'overnight',
  'worked',
  'normal',
  'overtime',
  'wage',
  'note',
]

/** Cột hiển thị trên bảng lương (màn hình, PNG, PDF). */
export const REPORT_COLUMN_KEYS: ExportColumnKey[] = [
  'date',
  'weekday',
  'name',
  'start',
  'end',
  'worked',
  'normal',
  'overtime',
  'wage',
  'total',
]

const COLUMN_WIDTHS: Record<ExportColumnKey, number> = {
  date: 14,
  weekday: 8,
  name: 18,
  type: 14,
  shiftCount: 8,
  start: 10,
  end: 12,
  overnight: 11,
  worked: 12,
  normal: 12,
  overtime: 13,
  wage: 14,
  total: 15,
  note: 24,
}

function selectedColumns(
  order: ExportColumnKey[],
  selection: Partial<ExportColumnSelection> | undefined,
  settings: Settings,
): ExportColumnKey[] {
  const normalized = normalizeExportSelection(selection, settings)
  return order.filter((key) => normalized[key])
}

function buildDetailRows(shifts: Shift[], settings: Settings): DetailRow[] {
  const summary = computePeriod(shifts, settings)
  return summary.days.flatMap((day) =>
    day.shifts.map((item) => {
      const edge = clockEdge(item.shift.start, item.shift.end)
      return {
        date: day.date,
        weekday: weekday(day.date),
        name: item.shift.name,
        type: shiftTypeMeta(item.shift.type).label,
        start: item.shift.start,
        end: edge.label,
        overnight: edge.overnight,
        workedMinutes: item.workedMinutes,
        normalMinutes: item.normalMinutes,
        overtimeMinutes: item.overtimeMinutes,
        wage: item.wage,
        note: item.shift.note ?? '',
      }
    }),
  )
}

function buildSummaryRows(summary: PeriodSummary): SummaryRow[] {
  return summary.days.map((day) => {
    const first = day.shifts[0]?.shift
    // Ca qua đêm có thể kết thúc muộn hơn một ca khác bắt đầu sau nó,
    // nên chọn ca có giờ kết thúc thực tế muộn nhất (đã cộng ngày nếu qua đêm).
    const last = latestClockEnd(day.shifts.map((item) => item.shift))
    const lastEdge = last ? clockEdge(last.start, last.end) : null
    return {
      date: day.date,
      weekday: weekday(day.date),
      shiftCount: day.shifts.length,
      start: first?.start ?? '',
      end: lastEdge?.label ?? '',
      overnight: day.shifts.some((item) => isOvernight(item.shift.start, item.shift.end)),
      normalMinutes: day.normalMinutes,
      overtimeMinutes: day.overtimeMinutes,
      wage: day.basePay + day.overtimePay,
      total: day.totalWage,
    }
  })
}

const SUMMARY_CELL: Record<ExportColumnKey, (row: SummaryRow) => string | number> = {
  date: (row) => formatDate(row.date),
  weekday: (row) => row.weekday,
  shiftCount: (row) => row.shiftCount,
  start: (row) => row.start,
  end: (row) => row.end,
  overnight: (row) => (row.overnight ? 'Có' : 'Không'),
  normal: (row) => Number((row.normalMinutes / 60).toFixed(2)),
  overtime: (row) => Number((row.overtimeMinutes / 60).toFixed(2)),
  wage: (row) => row.wage,
  total: (row) => row.total,
  name: () => '',
  type: () => '',
  worked: () => 0,
  note: () => '',
}

const DETAIL_CELL: Record<ExportColumnKey, (row: DetailRow) => string | number> = {
  date: (row) => formatDate(row.date),
  weekday: (row) => row.weekday,
  name: (row) => row.name,
  type: (row) => row.type,
  start: (row) => row.start,
  end: (row) => row.end,
  overnight: (row) => (row.overnight ? 'Có' : 'Không'),
  worked: (row) => Number((row.workedMinutes / 60).toFixed(2)),
  normal: (row) => Number((row.normalMinutes / 60).toFixed(2)),
  overtime: (row) => Number((row.overtimeMinutes / 60).toFixed(2)),
  wage: (row) => row.wage,
  note: (row) => row.note,
  shiftCount: () => 0,
  total: () => 0,
}

function csvEscape(value: string | number): string {
  const text = String(value)
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function exportCsv(
  shifts: Shift[],
  settings: Settings,
  filename: string,
  selection?: Partial<ExportColumnSelection>,
): void {
  const rows = buildDetailRows(shifts, settings)
  const keys = selectedColumns(DETAIL_COLUMN_KEYS, selection, settings)
  const header = keys.map((key) => EXPORT_COLUMN_LABELS[key])
  const lines = [
    header.join(','),
    ...rows.map((row) =>
      keys
        .map((key) => csvEscape(DETAIL_CELL[key](row)))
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

type XlsxModule = typeof import('xlsx')

const HOUR_COLUMN_KEYS = new Set<ExportColumnKey>(['worked', 'normal', 'overtime'])
const MONEY_COLUMN_KEYS = new Set<ExportColumnKey>(['wage', 'total'])

/** Định dạng sheet cho dễ đọc: số, bộ lọc, gộp tiêu đề và lề in. */
function polishSheet(
  XLSX: XlsxModule,
  sheet: import('xlsx').WorkSheet,
  keys: ExportColumnKey[],
  headerRow: number,
  firstDataRow: number,
  lastDataRow: number,
  titleRows: number[],
  extraNumberRows: number[] = [],
): void {
  const numberRows = new Set<number>(extraNumberRows)
  for (let row = firstDataRow; row <= lastDataRow; row += 1) numberRows.add(row)

  keys.forEach((key, col) => {
    for (const row of numberRows) {
      const cell = sheet[XLSX.utils.encode_cell({ r: row - 1, c: col })]
      if (!cell || cell.t !== 'n') continue
      if (HOUR_COLUMN_KEYS.has(key)) cell.z = '0.00'
      else if (MONEY_COLUMN_KEYS.has(key)) cell.z = '#,##0'
      else if (key === 'shiftCount') cell.z = '0'
    }
  })

  if (lastDataRow >= firstDataRow) {
    const lastCol = XLSX.utils.encode_col(Math.max(0, keys.length - 1))
    sheet['!autofilter'] = { ref: `A${headerRow}:${lastCol}${lastDataRow}` }
  }

  if (titleRows.length > 0 && keys.length > 1) {
    sheet['!merges'] = titleRows.map((row) => ({
      s: { r: row - 1, c: 0 },
      e: { r: row - 1, c: keys.length - 1 },
    }))
  }

  sheet['!margins'] = {
    left: 0.4,
    right: 0.4,
    top: 0.5,
    bottom: 0.5,
    header: 0.2,
    footer: 0.2,
  }
}

export async function buildPayrollWorkbook(
  summary: PeriodSummary,
  settings: Settings,
  periodLabel: string,
  selection?: Partial<ExportColumnSelection>,
) {
  const XLSX = await import('xlsx')
  const workbook = XLSX.utils.book_new()

  const showOvertime = settings.overtimeEnabled !== false
  const summaryKeys = selectedColumns(SUMMARY_COLUMN_KEYS, selection, settings)
  const detailKeys = selectedColumns(DETAIL_COLUMN_KEYS, selection, settings)

  const info: (string | number)[][] = [
    ['BẢNG LƯƠNG'],
    [settings.companyName || 'Chấm công & Lương'],
    [`Kỳ lương: ${periodLabel}`],
    [`Nhân viên: ${settings.employeeName || '—'}`],
    [
      `Lương/giờ: ${formatMoney(settings.hourlyRate, settings.currency)}`,
      ...(showOvertime ? [`Hệ số tăng ca: ${settings.overtimeMultiplier}`] : []),
    ],
    [],
    summaryKeys.map((key) => EXPORT_COLUMN_LABELS[key]),
  ]

  for (const row of buildSummaryRows(summary)) {
    info.push(summaryKeys.map((key) => SUMMARY_CELL[key](row)))
  }

  info.push([])
  const totalRow = summaryKeys.map((key, index) => {
    if (index === 0) return 'TỔNG CỘNG'
    switch (key) {
      case 'shiftCount':
        return summary.shiftCount
      case 'normal':
        return Number((summary.normalMinutes / 60).toFixed(2))
      case 'overtime':
        return Number((summary.overtimeMinutes / 60).toFixed(2))
      case 'wage':
        return summary.basePay + summary.overtimePay
      case 'total':
        return summary.totalWage
      default:
        return ''
    }
  })
  info.push(totalRow)
  info.push([])

  const allShifts = summary.days.flatMap((day) => day.shifts)
  const nightShifts = allShifts.filter((item) => isNightShift(item.shift))
  const dayShifts = allShifts.filter((item) => !isNightShift(item.shift))
  const nightMinutes = nightShifts.reduce((total, item) => total + item.workedMinutes, 0)
  const dayMinutes = dayShifts.reduce((total, item) => total + item.workedMinutes, 0)
  const overnightCount = allShifts.filter((item) =>
    isOvernight(item.shift.start, item.shift.end),
  ).length

  info.push([
    `Số ngày làm: ${summary.workdays}`,
    `Tổng giờ: ${formatHours(summary.workedMinutes)}`,
    `Ca qua đêm: ${overnightCount}`,
  ])
  info.push([
    `Ca ngày: ${dayShifts.length} ca · ${formatHours(dayMinutes)}`,
    `Ca đêm: ${nightShifts.length} ca · ${formatHours(nightMinutes)}`,
  ])
  info.push(
    showOvertime
      ? [
          `Giờ tăng ca: ${formatHours(summary.overtimeMinutes)}`,
          `Tổng thu nhập: ${formatMoney(summary.totalWage, settings.currency)}`,
        ]
      : [`Tổng thu nhập: ${formatMoney(summary.totalWage, settings.currency)}`],
  )
  info.push([])
  info.push(['Ghi chú: Giờ Về có (+1) là ca qua đêm, kết thúc vào ngày hôm sau.'])

  const sheet = XLSX.utils.aoa_to_sheet(info)
  sheet['!cols'] = summaryKeys.map((key) => ({ wch: COLUMN_WIDTHS[key] }))
  polishSheet(
    XLSX,
    sheet,
    summaryKeys,
    7,
    8,
    7 + summary.days.length,
    [1, 2, 3, 4],
    [9 + summary.days.length],
  )
  XLSX.utils.book_append_sheet(workbook, sheet, 'Bảng lương')

  const detail = buildDetailRows(
    summary.days.flatMap((day) => day.shifts.map((item) => item.shift)),
    settings,
  )
  const detailRows = [
    detailKeys.map((key) => EXPORT_COLUMN_LABELS[key]),
    ...detail.map((row) => detailKeys.map((key) => DETAIL_CELL[key](row))),
  ]
  const detailSheet = XLSX.utils.aoa_to_sheet(detailRows)
  detailSheet['!cols'] = detailKeys.map((key) => ({ wch: COLUMN_WIDTHS[key] }))
  polishSheet(XLSX, detailSheet, detailKeys, 1, 2, 1 + detail.length, [])
  XLSX.utils.book_append_sheet(workbook, detailSheet, 'Chi tiết ca')

  return workbook
}

export async function exportXlsx(
  summary: PeriodSummary,
  settings: Settings,
  periodLabel: string,
  filename: string,
  selection?: Partial<ExportColumnSelection>,
): Promise<void> {
  const workbook = await buildPayrollWorkbook(summary, settings, periodLabel, selection)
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
