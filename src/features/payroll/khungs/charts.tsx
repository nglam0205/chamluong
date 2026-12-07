/**
 * Biểu đồ chung — viết bằng SVG thuần, token màu lấy từ chart.tokens.ts.
 *
 * Tuân thủ quy tắc dataviz (đã kiểm định bằng validate_palette):
 *  - mark mảnh (bar ≤ 24px, line 2px), bo góc 4px ở đầu dữ liệu, vuông ở baseline
 *  - lưới hairline 1px mờ, KHÔNG dashed
 *  - text KHÔNG mang màu series (dùng text token); màu nằm ở mark bên cạnh
 *  - legend LUÔN có khi ≥ 2 series; 1 series thì title tự giải thích
 *  - tooltip enhance, không gate: mọi giá trị đều còn ở bảng/direct-label
 *  - hover target ≥ 24px (vùng hit rộng hơn mark)
 */

import { useEffect, useMemo, useState } from 'react'
import {
  categoricalColor,
  chartChrome,
  singleHue,
  type ChartMode,
} from './chart.tokens'

export function useChartMode(): ChartMode {
  const [mode, setMode] = useState<ChartMode>('light')
  useEffect(() => {
    const update = () =>
      setMode(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
    update()
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])
  return mode
}

// ─────────────────────────────────────────────────────────────────────────────
// Formatter VND dùng chung (không import antd để giữ component độc lập)
// ─────────────────────────────────────────────────────────────────────────────

const vnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
export function fmtMoney(value: number): string {
  return `${vnd.format(Math.round(Number.isFinite(value) ? value : 0))} ₫`
}
/** Rút gọn cho trục biểu đồ: 167450000 -> "167,5M". */
export function fmtCompact(value: number): string {
  const safe = Math.round(Number.isFinite(value) ? value : 0)
  if (Math.abs(safe) >= 1_000_000_000) return `${(safe / 1_000_000_000).toFixed(1).replace('.', ',')}T`
  if (Math.abs(safe) >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace('.', ',')}M`
  if (Math.abs(safe) >= 1_000) return `${(safe / 1_000).toFixed(0)}K`
  return String(safe)
}

// ─────────────────────────────────────────────────────────────────────────────
// TrendChart — xu hướng quỹ lương nhiều kỳ (line)
// ─────────────────────────────────────────────────────────────────────────────

export interface TrendPoint {
  key: string // YYYY-MM
  label: string // "T6", "T7"...
  gross: number
  net: number
}

const W = 640
const H = 220
const PAD = { top: 16, right: 16, bottom: 28, left: 52 }

export function TrendChart({ data }: { data: TrendPoint[] }) {
  const mode = useChartMode()
  const chrome = chartChrome(mode)
  const [hover, setHover] = useState<number | null>(null)

  const { series, max } = useMemo(() => {
    const all = data.flatMap((p) => [p.gross, p.net])
    const maxValue = Math.max(1, ...all)
    const nice = niceCeil(maxValue)
    return { series: [categoricalColor(0, mode), singleHue(mode)], max: nice }
  }, [data, mode])

  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (data.length <= 1 ? 0 : (i / (data.length - 1)) * innerW)
  const y = (value: number) => PAD.top + innerH - (value / max) * innerH

  const grossPath = useMemo(
    () => data.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i)} ${y(p.gross)}`).join(' '),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, max],
  )
  const netPath = useMemo(
    () => data.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i)} ${y(p.net)}`).join(' '),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, max],
  )

  // Giá trị "tròn đẹp" cho trục Y: tối đa 4 mốc.
  const ticks = Array.from({ length: 4 }, (_, i) => (max / 3) * i)

  const hovered = hover !== null ? data[hover] : null

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Xu hướng quỹ lương từ ${data[0]?.label ?? ''} đến ${data[data.length - 1]?.label ?? ''}`}
        className="w-full"
      >
        {/* Lưới hairline */}
        {ticks.map((tick) => (
          <line
            key={tick}
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(tick)}
            y2={y(tick)}
            stroke={chrome.gridline}
            strokeWidth={1}
          />
        ))}
        <line x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} stroke={chrome.baseline} strokeWidth={1} />

        {/* Nhãn trục Y */}
        {ticks.map((tick) => (
          <text
            key={`tick-${tick}`}
            x={PAD.left - 8}
            y={y(tick) + 4}
            textAnchor="end"
            fontSize={11}
            fill={chrome.textMuted}
          >
            {fmtCompact(tick)}
          </text>
        ))}

        {/* Crosshair */}
        {hovered && hover !== null && (
          <line
            x1={x(hover)}
            x2={x(hover)}
            y1={PAD.top}
            y2={H - PAD.bottom}
            stroke={chrome.textMuted}
            strokeWidth={1}
            opacity={0.6}
          />
        )}

        {/* Area wash cho gross (series chính) */}
        <path
          d={`${grossPath} L ${x(data.length - 1)} ${y(0)} L ${x(0)} ${y(0)} Z`}
          fill={series[0]}
          opacity={0.1}
        />

        {/* Lines */}
        <path d={grossPath} fill="none" stroke={series[0]} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        <path d={netPath} fill="none" stroke={series[1]} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />

        {/* End-dots (≥ 8px) */}
        {data.map((p, i) => (
          <g key={p.key}>
            <circle cx={x(i)} cy={y(p.gross)} r={4} fill={series[0]} />
            <circle cx={x(i)} cy={y(p.net)} r={4} fill={chrome.surface} stroke={series[1]} strokeWidth={2} />
          </g>
        ))}

        {/* Hit area (24px) — nằm trên cùng để bắt hover */}
        {data.map((p, i) => (
          <rect
            key={`hit-${p.key}`}
            x={x(i) - 12}
            y={PAD.top}
            width={24}
            height={innerH}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            tabIndex={0}
            role="button"
            aria-label={`${p.label}: gross ${fmtMoney(p.gross)}, net ${fmtMoney(p.net)}`}
          />
        ))}

        {/* Nhãn trục X (thưa dần nếu dài) */}
        {data.map((p, i) => {
          const step = Math.max(1, Math.ceil(data.length / 12))
          if (i % step !== 0 && i !== data.length - 1) return null
          return (
            <text key={`x-${p.key}`} x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill={chrome.textMuted}>
              {p.label}
            </text>
          )
        })}
      </svg>

      {/* Legend — 2 series bắt buộc có */}
      <div className="mt-1 flex items-center gap-4 px-1 text-xs text-[var(--text-2)]">
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block h-[2px] w-4 rounded" style={{ background: series[0] }} />
          Quỹ lương Gross
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block h-[2px] w-4 rounded" style={{ background: series[1] }} />
          Thực lãnh (Net)
        </span>
      </div>

      {/* Tooltip */}
      {hovered && hover !== null && (
        <div
          role="tooltip"
          className="pointer-events-none absolute top-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs shadow-lg"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: hover > data.length / 2 ? 'translateX(-100%)' : undefined }}
        >
          <p className="font-semibold text-[var(--text)]">Tháng {hovered.label}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[var(--text-2)]">
            <i className="inline-block h-[2px] w-4 rounded" style={{ background: series[0] }} />
            Gross <strong className="ml-auto font-semibold text-[var(--text)]">{fmtMoney(hovered.gross)}</strong>
          </p>
          <p className="flex items-center gap-1.5 text-[var(--text-2)]">
            <i className="inline-block h-[2px] w-4 rounded" style={{ background: series[1] }} />
            Net <strong className="ml-auto font-semibold text-[var(--text)]">{fmtMoney(hovered.net)}</strong>
          </p>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// RankedBars — top phòng ban tốn lương nhất (bar ngang xếp hạng, 1 sắc)
// ─────────────────────────────────────────────────────────────────────────────

export interface RankedBarItem {
  key: string
  label: string
  value: number
  colorSlot: number
}

export function RankedBars({ data }: { data: RankedBarItem[] }) {
  const mode = useChartMode()
  const max = Math.max(1, ...data.map((d) => d.value))
  const [hover, setHover] = useState<number | null>(null)

  return (
    <ul className="flex flex-col gap-2" role="img" aria-label="Top phòng ban theo quỹ lương">
      {data.map((item, i) => {
        const ratio = item.value / max
        const color = categoricalColor(item.colorSlot, mode)
        return (
          <li
            key={item.key}
            className="group flex items-center gap-3"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="w-28 shrink-0 truncate text-sm text-[var(--text)]">{item.label}</span>
            <div className="relative h-4 flex-1 rounded bg-[var(--surface-soft)]">
              {/* Bar mảnh, bo 4px đầu, vuông baseline */}
              <div
                className="h-4 rounded-r-sm"
                style={{
                  width: `${ratio * 100}%`,
                  background: color,
                  opacity: hover === i ? 1 : 0.9,
                  transition: 'opacity .15s',
                }}
              />
            </div>
            {/* Giá trị direct-label bên phải bar (cần vì light-mode aqua/vàng < 3:1 contrast) */}
            <span
              className="w-28 shrink-0 text-right text-sm font-medium tabular-nums text-[var(--text)]"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {fmtCompact(item.value)}
            </span>
            {/* Tooltip hiện số đầy đủ khi hover */}
            <span
              role="tooltip"
              className={`pointer-events-none absolute right-2 rounded bg-[var(--text)] px-2 py-1 text-xs text-[var(--surface)] ${hover === i ? 'opacity-100' : 'opacity-0'} transition-opacity`}
              style={{ top: '-28px' }}
            >
              {fmtMoney(item.value)}
            </span>
          </li>
        )
      })}
      {data.length === 0 && <li className="text-sm text-[var(--text-3)]">Chưa có dữ liệu</li>}
    </ul>
  )
}

/** Làm tròn trục lên số đẹp (nice number) — tránh trục 4.73 lẻ. */
function niceCeil(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, value)))
  const normalized = value / magnitude
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10
  return nice * magnitude
}
