import dayjs from 'dayjs'
import type { PeriodSummary, Settings } from '../types'
import { formatDate, formatDuration, formatHours, formatMoney, weekday } from '../lib/format'
import { timeToMinutes } from '../lib/calc'
import { memo } from 'react'

interface Props {
  settings: Settings
  summary: PeriodSummary
  month: string
}

function PayrollReport({ settings, summary, month }: Props) {
  const now = dayjs()
  const shiftPay = summary.basePay + summary.overtimePay
  const showOvertime = settings.overtimeEnabled !== false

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
        {showOvertime && <span>Tăng ca: <strong>×{settings.overtimeMultiplier}</strong></span>}
      </div>

      <table className="payroll-table">
        <thead>
          <tr>
            <th>Ngày</th>
            <th>Thứ</th>
            <th className="left">Ca làm &amp; giờ</th>
            <th>Giờ thường</th>
            {showOvertime && <th>Giờ tăng ca</th>}
            <th className="right">Lương ngày</th>
            <th className="right">Tổng ngày</th>
          </tr>
        </thead>
        <tbody>
          {summary.days.length === 0 && (
            <tr>
              <td colSpan={showOvertime ? 7 : 6} className="payroll-empty">
                Chưa có dữ liệu chấm công trong tháng này
              </td>
            </tr>
          )}
          {summary.days.map((day) => (
            <tr key={day.date}>
              <td>{formatDate(day.date)}</td>
              <td>{weekday(day.date)}</td>
              <td className="left">
                <div className="payroll-shifts">
                  {day.shifts.map((item) => {
                    const overnight = timeToMinutes(item.shift.end) < timeToMinutes(item.shift.start)
                    return (
                      <div className="payroll-shift" key={item.shift.id}>
                        <strong>{item.shift.name}</strong>
                        <span>
                          {item.shift.start} – {item.shift.end}
                          {overnight ? ' · qua đêm' : ''} · {formatDuration(item.workedMinutes)}
                        </span>
                        {item.shift.note && <em>{item.shift.note}</em>}
                      </div>
                    )
                  })}
                </div>
              </td>
              <td>{formatHours(day.normalMinutes)}</td>
              {showOvertime && <td>{formatHours(day.overtimeMinutes)}</td>}
              <td className="right">{formatMoney(day.basePay + day.overtimePay, settings.currency)}</td>
              <td className="right strong">{formatMoney(day.totalWage, settings.currency)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3}>TỔNG CỘNG ({summary.workdays} ngày)</td>
            <td>{formatHours(summary.normalMinutes)}</td>
            {showOvertime && <td>{formatHours(summary.overtimeMinutes)}</td>}
            <td className="right">{formatMoney(shiftPay, settings.currency)}</td>
            <td className="right">{formatMoney(summary.totalWage, settings.currency)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="payroll-total-line">
        <span>
          Tổng giờ làm: <strong>{formatHours(summary.workedMinutes)}</strong>
        </span>
        {showOvertime && <span>Giờ tăng ca: <strong>{formatHours(summary.overtimeMinutes)}</strong></span>}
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
