import { Empty } from 'antd'
import { formatHours } from '../lib/format'
import { SHIFT_TYPES } from '../lib/calc'
import type { ShiftType } from '../types'
import { memo } from 'react'

export interface TypeDatum {
  type: ShiftType
  minutes: number
}

function ShiftTypeChart({ data }: { data: TypeDatum[] }) {
  const total = data.reduce((sum, item) => sum + item.minutes, 0)
  const visible = data.filter((item) => item.minutes > 0)

  if (total === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu ca" />
  }

  const radius = 15.9155
  const circumference = 2 * Math.PI * radius
  let offset = 0

  return (
    <div className="donut-wrap">
      <div className="donut">
        <svg viewBox="0 0 42 42" role="img" aria-label="Cơ cấu giờ làm theo loại ca">
          <circle
            cx="21"
            cy="21"
            r={radius}
            fill="none"
            className="donut-track"
            strokeWidth="5"
          />
          {visible.map((item) => {
            const meta = SHIFT_TYPES.find((type) => type.value === item.type)
            const fraction = item.minutes / total
            const dash = `${fraction * circumference} ${circumference}`
            const dashOffset = -offset * circumference
            offset += fraction
            return (
              <circle
                key={item.type}
                cx="21"
                cy="21"
                r={radius}
                fill="none"
                stroke={meta?.color ?? '#8c8c8c'}
                strokeWidth="5"
                strokeDasharray={dash}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 21 21)"
              >
                <title>{`${meta?.label ?? item.type}: ${formatHours(item.minutes)}`}</title>
              </circle>
            )
          })}
        </svg>
        <div className="donut-center">
          <strong>{formatHours(total)}</strong>
          <span>Tổng giờ</span>
        </div>
      </div>

      <div className="donut-legend">
        {visible
          .slice()
          .sort((a, b) => b.minutes - a.minutes)
          .map((item) => {
            const meta = SHIFT_TYPES.find((type) => type.value === item.type)
            return (
              <div className="donut-legend-row" key={item.type}>
                <span className="donut-name">
                  <i className="dot" style={{ background: meta?.color ?? '#8c8c8c' }} />
                  {meta?.label ?? item.type}
                </span>
                <span className="donut-value">
                  {formatHours(item.minutes)}
                  <em>{Math.round((item.minutes / total) * 100)}%</em>
                </span>
              </div>
            )
          })}
      </div>
    </div>
  )
}

export default memo(ShiftTypeChart)
