import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Settings, Shift } from '../types'
import { DEFAULT_SETTINGS, computePeriod } from '../lib/calc'
import { defaultExportSelection } from '../lib/export'
import PayrollReport from './PayrollReport'

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  hourlyRate: 50000,
  overtimeEnabled: false,
  rounding: 'none',
}

const shifts: Shift[] = [
  {
    id: 'shift-1',
    date: '2026-11-02',
    name: 'Ca hành chính',
    type: 'office',
    start: '08:00',
    end: '18:00',
    createdAt: 0,
    updatedAt: 0,
  },
]

const summary = computePeriod(shifts, settings)

const nightSummary = computePeriod(
  [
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
  ],
  settings,
)

describe('PayrollReport', () => {
  it('hiển thị cột Làm/Về và tôn trọng lựa chọn cột', () => {
    const html = renderToStaticMarkup(
      <PayrollReport
        settings={settings}
        summary={summary}
        month="2026-11"
        columns={{
          ...defaultExportSelection(settings),
          weekday: false,
          normal: false,
        }}
      />,
    )

    expect(html).toContain('>Làm<')
    expect(html).toContain('>Về<')
    expect(html).toContain('08:00')
    expect(html).toContain('18:00')
    expect(html).not.toContain('>Thứ<')
    expect(html).not.toContain('>Giờ thường<')
  })

  it('đánh dấu giờ Về của ca qua đêm là hôm sau', () => {
    const html = renderToStaticMarkup(
      <PayrollReport settings={settings} summary={nightSummary} month="2026-11" />,
    )

    expect(html).toContain('22:00')
    expect(html).toContain('06:00 (+1)')
    expect(html).toContain('qua đêm')
    expect(html).toContain('Ghi chú: giờ Về có (+1)')
    expect(html).toContain('Ca đêm: <strong>1 ca · 8 h</strong>')
  })
})
