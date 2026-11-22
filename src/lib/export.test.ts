import { afterEach, describe, expect, it, vi } from 'vitest'
import * as XLSX from 'xlsx'
import type { Settings, Shift } from '../types'
import { DEFAULT_SETTINGS, computePeriod } from './calc'
import { buildPayrollWorkbook, exportPng, printPayroll } from './export'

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
  it('tạo đủ 2 sheet và tổng đúng khi tắt tăng ca', async () => {
    const workbook = await buildPayrollWorkbook(summary, settings, 'Tháng 11/2026')
    expect(workbook.SheetNames).toEqual(['Bảng lương', 'Chi tiết ca'])

    const infoRows = XLSX.utils.sheet_to_json<(string | number)[]>(
      workbook.Sheets['Bảng lương'],
      { header: 1 },
    )
    const flat = infoRows.map((row) => row.join(' '))
    expect(flat.some((line) => line.includes('Tăng ca: Tắt'))).toBe(true)

    const totalRow = infoRows.find((row) => row[0] === 'TỔNG CỘNG')
    expect(totalRow).toBeDefined()
    expect(totalRow?.[2]).toBe(1)
    expect(totalRow?.[4]).toBe(0)
    expect(totalRow?.[6]).toBe(500000)

    const detailRows = XLSX.utils.sheet_to_json<(string | number)[]>(
      workbook.Sheets['Chi tiết ca'],
      { header: 1 },
    )
    const detail = detailRows.find((row) => row[0] === '02/11/2026')
    expect(detail?.[2]).toBe('Ca hành chính')
    expect(detail?.[8]).toBe(0)
    expect(detail?.[9]).toBe(500000)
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
    expect(totalRow?.[4]).toBe(2)
    expect(totalRow?.[6]).toBe(550000)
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
