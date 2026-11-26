import { FilePdfOutlined } from '@ant-design/icons'
import { Button, Empty, Tag, Typography } from 'antd'
import type { PeriodSummary, Settings } from '../types'
import { formatDate, formatHours, formatMoney, weekday } from '../lib/format'
import { memo } from 'react'

const { Text } = Typography

interface Props {
  summary: PeriodSummary
  settings: Settings
  onOpenFull: () => void
}

function MobilePayrollSummary({ summary, settings, onOpenFull }: Props) {
  if (summary.days.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu lương tháng này" />
  }

  return (
    <div className="mobile-payroll">
      <div className="mp-stats">
        <div>
          <span>Ngày công</span>
          <strong>{summary.workdays}</strong>
        </div>
        <div>
          <span>Tổng giờ</span>
          <strong>{formatHours(summary.workedMinutes)}</strong>
        </div>
        {settings.overtimeEnabled !== false && <div><span>Tăng ca</span><strong>{formatHours(summary.overtimeMinutes)}</strong></div>}
      </div>

      <div className="mp-days">
        {summary.days.map((day) => (
          <div className="mp-row" key={day.date}>
            <div className="mp-date">
              <Text strong>{formatDate(day.date)}</Text>
              <Text type="secondary">
                {weekday(day.date)} · {day.shifts.length} ca
              </Text>
            </div>
            <div className="mp-shifts">
              {day.shifts.map((item) => (
                <Tag key={item.shift.id} bordered={false} color="blue">
                  {item.shift.start}–{item.shift.end}
                </Tag>
              ))}
            </div>
            <div className="mp-money">
              <Text strong>{formatMoney(day.totalWage, settings.currency)}</Text>
              <Text type="secondary">{formatHours(day.workedMinutes)}</Text>
            </div>
          </div>
        ))}
      </div>

      <div className="mp-total is-grand">
        <span>Tổng thu nhập tháng</span>
        <strong>{formatMoney(summary.totalWage, settings.currency)}</strong>
      </div>

      <Button block icon={<FilePdfOutlined />} onClick={onOpenFull}>
        Xem bảng lương đầy đủ
      </Button>
    </div>
  )
}

export default memo(MobilePayrollSummary)
