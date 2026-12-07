import { afterEach, describe, expect, it, vi } from 'vitest'
import * as XLSX from 'xlsx'
import type { Settings, Shift } from '../types'
import { DEFAULT_SETTINGS, computePeriod } from './calc'
import {
  buildPayrollWorkbook,
  defaultExportSelection,
  exportPng,
  printPayroll,
} from './export'

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  hourlyRate: 50000,
  overtimeEnabled: false,
  rounding: 'none',
  currency: '₫',
}

const shifts: Shift[] = [
  {
    id: 'shift-1',
    date: '2026-11-02',
    name: 'Ca hành chính',
    type: 'office',
    start: '08:00',
    end: '18:00',
    note: 'Kiểm thử',
    createdAt: 0,
    updatedAt: 0,
  },
]

const summary = computePeriod(shifts, settings)

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Excel export', () => {
  it('ẩn hoàn toàn cột tăng ca khi chức năng này tắt', async () => {
    const workbook = await buildPayrollWorkbook(summary, settings, 'Tháng 11/2026')
    expect(workbook.SheetNames).toEqual(['Bảng lương', 'Chi tiết ca'])

    const infoRows = XLSX.utils.sheet_to_json<(string | number)[]>(
      workbook.Sheets['Bảng lương'],
      { header: 1 },
    )
    const flat = infoRows.map((row) => row.join(' '))
    expect(flat.some((line) => line.includes('Tăng ca'))).toBe(false)
    expect(flat.some((line) => line.includes('Ca ngày: 1 ca · 10 h'))).toBe(true)
    expect(flat.some((line) => line.includes('Ca đêm: 0 ca · 0 h'))).toBe(true)

    const totalRow = infoRows.find((row) => row[0] === 'TỔNG CỘNG')
    expect(totalRow).toBeDefined()
    expect(totalRow?.[2]).toBe(1)
    expect(totalRow?.[7]).toBe(500000)
    expect(totalRow?.[8]).toBe(500000)

    const detailRows = XLSX.utils.sheet_to_json<(string | number)[]>(
      workbook.Sheets['Chi tiết ca'],
      { header: 1 },
    )
    const detailHeader = detailRows[0]
    expect(detailHeader?.[4]).toBe('Làm')
    expect(detailHeader?.[5]).toBe('Về')
    expect(detailHeader?.[6]).toBe('Qua đêm')
    const detail = detailRows.find((row) => row[0] === '02/11/2026')
    expect(detail?.[2]).toBe('Ca hành chính')
    expect(detail?.[4]).toBe('08:00')
    expect(detail?.[5]).toBe('18:00')
    expect(detail?.[6]).toBe('Không')
    expect(detail?.[9]).toBe(500000)

    const summarySheet = workbook.Sheets['Bảng lương']
    expect(summarySheet['!autofilter']).toEqual({ ref: 'A7:I8' })
    expect(summarySheet['G8'].z).toBe('0.00')
    expect(summarySheet['I8'].z).toBe('#,##0')
    expect(summarySheet['I10'].z).toBe('#,##0')
    expect(summarySheet['!merges']?.[0]).toEqual({
      s: { r: 0, c: 0 },
      e: { r: 0, c: 8 },
    })
    expect(workbook.Sheets['Chi tiết ca']['!autofilter']).toEqual({ ref: 'A1:K2' })
  })

  it('ghi giờ tăng ca vào Excel khi bật', async () => {
    const otSettings = { ...settings, overtimeEnabled: true }
    const otSummary = computePeriod(shifts, otSettings)
    const workbook = await buildPayrollWorkbook(otSummary, otSettings, 'Tháng 11/2026')
    const infoRows = XLSX.utils.sheet_to_json<(string | number)[]>(
      workbook.Sheets['Bảng lương'],
      { header: 1 },
    )
    const totalRow = infoRows.find((row) => row[0] === 'TỔNG CỘNG')
    expect(totalRow?.[6]).toBe(8)
    expect(totalRow?.[7]).toBe(2)
    expect(totalRow?.[8]).toBe(550000)
    expect(totalRow?.[9]).toBe(550000)
  })

  it('cho phép chọn cột Làm/Về khi xuất báo cáo', async () => {
    const selection = {
      ...defaultExportSelection(settings),
      date: true,
      weekday: false,
      name: false,
      type: false,
      shiftCount: false,
      start: true,
      end: true,
      worked: false,
      normal: false,
      overtime: false,
      wage: true,
      total: false,
      note: false,
    }
    const workbook = await buildPayrollWorkbook(summary, settings, 'Tháng 11/2026', selection)

    const infoRows = XLSX.utils.sheet_to_json<(string | number)[]>(
      workbook.Sheets['Bảng lương'],
      { header: 1 },
    )
    expect(infoRows[6]).toEqual(['Ngày', 'Làm', 'Về', 'Qua đêm', 'Lương ca'])
    const totalRow = infoRows.find((row) => row[0] === 'TỔNG CỘNG')
    expect(totalRow).toEqual(['TỔNG CỘNG', '', '', '', 500000])

    const detailRows = XLSX.utils.sheet_to_json<(string | number)[]>(
      workbook.Sheets['Chi tiết ca'],
      { header: 1 },
    )
    expect(detailRows[0]).toEqual(['Ngày', 'Làm', 'Về', 'Qua đêm', 'Lương ca'])
    expect(detailRows[1]).toEqual(['02/11/2026', '08:00', '18:00', 'Không', 500000])
  })

  it('đánh dấu ca qua đêm bằng (+1) và cột Qua đêm', async () => {
    const nightShifts: Shift[] = [
      {
        id: 'shift-night',
        date: '2026-11-03',
        name: 'Ca đêm',
        type: 'night',
        start: '22:00',
        end: '06:00',
        createdAt: 0,
        updatedAt: 0,
      },
    ]
    const nightSummary = computePeriod(nightShifts, settings)
    const workbook = await buildPayrollWorkbook(nightSummary, settings, 'Tháng 11/2026')

    const infoRows = XLSX.utils.sheet_to_json<(string | number)[]>(
      workbook.Sheets['Bảng lương'],
      { header: 1 },
    )
    const summaryRow = infoRows.find((row) => row[0] === '03/11/2026')
    expect(summaryRow?.[3]).toBe('22:00')
    expect(summaryRow?.[4]).toBe('06:00 (+1)')
    expect(summaryRow?.[5]).toBe('Có')

    const detailRows = XLSX.utils.sheet_to_json<(string | number)[]>(
      workbook.Sheets['Chi tiết ca'],
      { header: 1 },
    )
    const detailRow = detailRows.find((row) => row[0] === '03/11/2026')
    expect(detailRow?.[4]).toBe('22:00')
    expect(detailRow?.[5]).toBe('06:00 (+1)')
    expect(detailRow?.[6]).toBe('Có')

    const flat = infoRows.map((row) => row.join(' '))
    expect(flat.some((line) => line.includes('Ca qua đêm: 1'))).toBe(true)
    expect(flat.some((line) => line.includes('Ca ngày: 0 ca · 0 h'))).toBe(true)
    expect(flat.some((line) => line.includes('Ca đêm: 1 ca · 8 h'))).toBe(true)
  })
})

describe('PNG/PDF export', () => {
  it('gọi html-to-image và tải file PNG', async () => {
    const toPng = vi.fn(async () => 'data:image/png;base64,AAA')
    vi.doMock('html-to-image', () => ({ toPng }))

    const click = vi.fn()
    const remove = vi.fn()
    const anchor = {
      href: '',
      download: '',
      click,
      remove,
    }
    const appendChild = vi.fn()
    const createObjectURL = vi.fn(() => 'blob:payroll')
    const revokeObjectURL = vi.fn()

    vi.stubGlobal('document', {
      createElement: vi.fn(() => anchor),
      body: { appendChild },
    })
    vi.stubGlobal('fetch', vi.fn(async () => ({ blob: async () => new Blob(['x']) })))
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })

    const node = {
      offsetWidth: 1000,
      offsetHeight: 1400,
      clientWidth: 1000,
      clientHeight: 1400,
    } as HTMLElement

    await exportPng(node, 'bang-luong.png')

    expect(toPng).toHaveBeenCalledWith(
      node,
      expect.objectContaining({
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        width: 1000,
        height: 1400,
        style: expect.objectContaining({ position: 'static', height: '1400px' }),
      }),
    )
    expect(appendChild).toHaveBeenCalledWith(anchor)
    expect(anchor.download).toBe('bang-luong.png')
    expect(click).toHaveBeenCalled()
    expect(remove).toHaveBeenCalled()
    expect(createObjectURL).toHaveBeenCalled()

    vi.doUnmock('html-to-image')
  })

  it('gọi hộp thoại in của trình duyệt', () => {
    const print = vi.fn()
    vi.stubGlobal('window', { print })
    printPayroll()
    expect(print).toHaveBeenCalledTimes(1)
  })
})
