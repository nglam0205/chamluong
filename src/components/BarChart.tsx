import { formatHours } from '../lib/format'
import { memo } from 'react'

export interface BarDatum {
  key: string
  label: string
  fullLabel: string
  normalMinutes: number
  overtimeMinutes: number
}

interface Props {
  data: BarDatum[]
  height?: number
}

function BarChart({ data, height = 190 }: Props) {
  const maxMinutes = Math.max(60, ...data.map((item) => item.normalMinutes + item.overtimeMinutes))
  const step = Math.max(1, Math.ceil(data.length / 10))

  return (
    <div className="bar-chart">
      <div className="bar-legend">
        <span>
          <i className="dot normal" /> Giờ thường
        </span>
        <span>
          <i className="dot overtime" /> Tăng ca
        </span>
      </div>

      <div className="bar-chart-body">
        <div className="bar-axis" style={{ height }}>
          <span>{formatHours(maxMinutes)}</span>
          <span>{formatHours(maxMinutes / 2)}</span>
          <span>0</span>
        </div>
        <div className="bar-area">
          <div className="bar-gridlines">
            <i />
            <i />
            <i />
          </div>
          <div className="bar-columns" style={{ height }}>
            {data.map((item, index) => {
              const total = item.normalMinutes + item.overtimeMinutes
              const ratio = total > 0 ? Math.max(total / maxMinutes, 0.02) : 0
              const showLabel = index % step === 0 || index === data.length - 1
              return (
                <div
                  className="bar-col"
                  key={item.key}
                  title={`${item.fullLabel}: ${formatHours(total)}${
                    item.overtimeMinutes > 0 ? ` (tăng ca ${formatHours(item.overtimeMinutes)})` : ''
                  }`}
                >
                  <div className="bar-track">
                    {total > 0 && (
                      <div className="bar-stack" style={{ height: `${ratio * 100}%` }}>
                        <div
                          className="bar-seg normal"
                          style={{ flexGrow: item.normalMinutes }}
                        />
                        <div
                          className="bar-seg overtime"
                          style={{ flexGrow: item.overtimeMinutes }}
                        />
                      </div>
                    )}
                  </div>
                  <span className={`bar-label${showLabel ? '' : ' is-hidden'}`}>
                    {item.label}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export default memo(BarChart)
