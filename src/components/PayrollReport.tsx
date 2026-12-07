import dayjs from 'dayjs'
import type { PeriodSummary, Settings } from '../types'
import { formatDate, formatDuration, formatHours, formatMoney, weekday } from '../lib/format'
import { clockEdge, isNightShift, isOvernight, latestClockEnd } from '../lib/time'
import {
  REPORT_COLUMN_KEYS,
  normalizeExportSelection,
  type ExportColumnKey,
  type ExportColumnSelection,
} from '../lib/export'
import { memo } from 'react'

interface Props {
  settings: Settings
  summary: PeriodSummary
  month: string
  /** Lựa chọn cột khi xuất báo cáo; bỏ trống để dùng mặc định. */
  columns?: Partial<ExportColumnSelection>
}

const NUMERIC_COLUMNS = new Set<ExportColumnKey>(['normal', 'overtime', 'wage', 'total'])

function PayrollReport({ settings, summary, month, columns }: Props) {
  const now = dayjs()
  const shiftPay = summary.basePay + summary.overtimePay
  const overtimeEnabled = settings.overtimeEnabled !== false
  const selected = normalizeExportSelection(columns, settings)
  const show = (key: ExportColumnKey) => selected[key]
  const reportKeys = REPORT_COLUMN_KEYS.filter((key) => selected[key])
  const firstNumeric = reportKeys.findIndex((key) => NUMERIC_COLUMNS.has(key))
  const labelSpan = firstNumeric === -1 ? reportKeys.length : firstNumeric
  const hasOvernight = summary.days.some((day) =>
    day.shifts.some((item) => isOvernight(item.shift.start, item.shift.end)),
  )
  const allShifts = summary.days.flatMap((day) => day.shifts)
  const nightShifts = allShifts.filter((item) => isNightShift(item.shift))
  const dayShifts = allShifts.filter((item) => !isNightShift(item.shift))
  const nightMinutes = nightShifts.reduce((total, item) => total + item.workedMinutes, 0)
  const dayMinutes = dayShifts.reduce((total, item) => total + item.workedMinutes, 0)

  const totalFor = (key: ExportColumnKey): string => {
    switch (key) {
      case 'normal':
        return formatHours(summary.normalMinutes)
      case 'overtime':
        return formatHours(summary.overtimeMinutes)
      case 'wage':
        return formatMoney(shiftPay, settings.currency)
      case 'total':
        return formatMoney(summary.totalWage, settings.currency)
      default:
        return ''
    }
  }

  return (
    <div className="payroll">
      <div className="payroll-head">
        {settings.companyName && <div className="payroll-company">{settings.companyName}</div>}
        <h1>BẢNG LƯƠNG THÁNG {dayjs(`${month}-01`).format('MM/YYYY')}</h1>
        <div className="payroll-employee">
          Nhân viên: <strong>{settings.employeeName || '………………………………'}</strong>
        </div>
      </div>

      <div className="payroll-meta">
        <span>
          Lương/giờ: <strong>{formatMoney(settings.hourlyRate, settings.currency)}</strong>
        </span>
        <span>
          Chuẩn/ngày: <strong>{settings.standardHoursPerDay} giờ</strong>
        </span>
        {overtimeEnabled && <span>Tăng ca: <strong>×{settings.overtimeMultiplier}</strong></span>}
      </div>

      <table className="payroll-table">
        <thead>
          <tr>
            {show('date') && <th>Ngày</th>}
            {show('weekday') && <th>Thứ</th>}
            {show('name') && <th className="left">Ca làm</th>}
            {show('start') && <th>Làm</th>}
            {show('end') && <th>Về</th>}
            {show('worked') && <th>Giờ làm</th>}
            {show('normal') && <th>Giờ thường</th>}
            {show('overtime') && <th>Giờ tăng ca</th>}
            {show('wage') && <th className="right">Lương ngày</th>}
            {show('total') && <th className="right">Tổng ngày</th>}
          </tr>
        </thead>
        <tbody>
          {summary.days.length === 0 && (
            <tr>
              <td colSpan={Math.max(1, reportKeys.length)} className="payroll-empty">
                Chưa có dữ liệu chấm công trong tháng này
              </td>
            </tr>
          )}
          {summary.days.map((day) => {
            const firstShift = day.shifts[0]?.shift
            const lastShift = latestClockEnd(day.shifts.map((item) => item.shift))
            const lastEdge = lastShift ? clockEdge(lastShift.start, lastShift.end) : null
            return (
              <tr key={day.date}>
                {show('date') && <td>{formatDate(day.date)}</td>}
                {show('weekday') && <td>{weekday(day.date)}</td>}
                {show('name') && (
                  <td className="left">
                    <div className="payroll-shifts">
                      {day.shifts.map((item) => {
                        const overnight = isOvernight(item.shift.start, item.shift.end)
                        return (
                          <div className="payroll-shift" key={item.shift.id}>
                            <strong>{item.shift.name}</strong>
                            <span>
                              {formatDuration(item.workedMinutes)}
                              {overnight ? ' · qua đêm' : ''}
                            </span>
                            {item.shift.note && <em>{item.shift.note}</em>}
                          </div>
                        )
                      })}
                    </div>
                  </td>
                )}
                {show('start') && <td>{firstShift?.start ?? ''}</td>}
                {show('end') && <td>{lastEdge?.label ?? ''}</td>}
                {show('worked') && <td>{formatHours(day.workedMinutes)}</td>}
                {show('normal') && <td>{formatHours(day.normalMinutes)}</td>}
                {show('overtime') && <td>{formatHours(day.overtimeMinutes)}</td>}
                {show('wage') && (
                  <td className="right">
                    {formatMoney(day.basePay + day.overtimePay, settings.currency)}
                  </td>
                )}
                {show('total') && (
                  <td className="right strong">
                    {formatMoney(day.totalWage, settings.currency)}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={Math.max(1, labelSpan)}>TỔNG CỘNG ({summary.workdays} ngày)</td>
            {reportKeys.slice(labelSpan).map((key) => (
              <td
                key={key}
                className={key === 'wage' || key === 'total' ? 'right' : undefined}
              >
                {totalFor(key)}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>

      {hasOvernight && (
        <div className="payroll-note">
          Ghi chú: giờ Về có (+1) là ca qua đêm, kết thúc vào ngày hôm sau.
        </div>
      )}

      <div className="payroll-total-line">
        <span>
          Tổng giờ làm: <strong>{formatHours(summary.workedMinutes)}</strong>
        </span>
        <span>
          Ca ngày: <strong>{dayShifts.length} ca · {formatHours(dayMinutes)}</strong>
        </span>
        <span>
          Ca đêm: <strong>{nightShifts.length} ca · {formatHours(nightMinutes)}</strong>
        </span>
        {overtimeEnabled && <span>Giờ tăng ca: <strong>{formatHours(summary.overtimeMinutes)}</strong></span>}
        <span>
          Tổng thu nhập: <strong>{formatMoney(summary.totalWage, settings.currency)}</strong>
        </span>
      </div>

      <div className="payroll-sign">
        <div>
          <span>Người lao động</span>
          <em>(Ký, họ tên)</em>
        </div>
        <div>
          <span>Người lập bảng</span>
          <em>
            Ngày {now.date()} tháng {now.month() + 1} năm {now.year()}
          </em>
        </div>
      </div>
    </div>
  )
}

export default memo(PayrollReport)
