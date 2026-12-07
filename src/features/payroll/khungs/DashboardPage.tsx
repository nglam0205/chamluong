/**
 * MÀN HÌNH 1/2 (scaffold): Dashboard tổng quan.
 *
 * Lớp UI này CHỈ gọi payroll.api.ts — không gọi fetch trực tiếp, không tính lương.
 * Mọi state (loading / empty / error) đều có nhánh xử lý.
 *
 * Quy tắc biểu đồ đã áp dụng:
 *  - Quỹ lương là 1 số nổi bật -> hero figure, KHÔNG vẽ biểu đồ 1 cột.
 *  - Xu hướng 6 kỳ -> line chart, 2 series (gross/net), legend + tooltip.
 *  - Top phòng ban -> ranked horizontal bars, 1 sắc cố định theo entity (colorSlot).
 *    Không tô màu theo giá trị (anti-pattern: value-ramp trên nominal category).
 *  - Một filter row duy nhất ở đầu trang (kỳ) -> scope mọi thứ bên dưới.
 */

import { useCallback, useEffect, useState } from 'react'
import {
  fetchDashboard,
  type DashboardSnapshot,
} from './payroll.api'
import { RankedBars, TrendChart, fmtMoney } from './charts'
import { Badge, Button, EmptyState, ErrorState, StatusBadge } from './ui.primitives'
import type { PayrollPeriodStatus } from './payroll.types'

interface Props {
  period: string
  onOpenPayroll: () => void
  onOpenAnomalies?: () => void
}

const STATUS_META: Record<PayrollPeriodStatus, { label: string; tone: 'success' | 'warning' | 'neutral'; icon: string }> = {
  draft: { label: 'Nháp', tone: 'neutral', icon: '○' },
  review: { label: 'Chờ duyệt', tone: 'warning', icon: '◐' },
  locked: { label: 'Đã chốt', tone: 'success', icon: '✓' },
}

export default function DashboardPage({ period, onOpenPayroll, onOpenAnomalies }: Props) {
  const [data, setData] = useState<DashboardSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await fetchDashboard(period))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi không xác định')
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    void load()
  }, [load])

  if (loading && !data) {
    return (
      <div className="space-y-4" role="status" aria-label="Đang tải tổng quan">
        <div className="h-8 w-64 animate-pulse rounded bg-[var(--surface-soft)]" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl bg-[var(--surface-soft)]" />
          ))}
        </div>
      </div>
    )
  }

  if (error) return <ErrorState message={error} onRetry={() => void load()} />
  if (!data) return <EmptyState title="Chưa có dữ liệu" description="Chưa có bản ghi lương cho kỳ này." />

  const meta = STATUS_META[data.period.status]

  return (
    <div className="space-y-6">
      {/* Header + filter row — MỘT hàng duy nhất scope toàn trang */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-3)]">Tổng quan</p>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--text)]">
            Bảng lương tháng {period.slice(5)}/{period.slice(0, 4)}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-2)]">
            Cập nhật lúc {new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={meta.tone} icon={<span aria-hidden="true">{meta.icon}</span>} label={meta.label} />
          <Button variant="secondary" onClick={() => void load()}>
            ↻ Làm mới
          </Button>
          <Button variant="primary" onClick={onOpenPayroll}>
            Mở bảng lương →
          </Button>
        </div>
      </header>

      {/* KPI row — hero figure là quỹ lương NET, đúng 1 số to (>=48px) */}
      <section aria-label="Chỉ số chính" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Hero */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 md:col-span-1">
          <p className="text-sm text-[var(--text-2)]">Quỹ lương (Gross)</p>
          <p className="mt-2 text-4xl font-semibold tracking-tight text-[var(--text)]">
            {fmtMoney(data.period.totalGross)}
          </p>
          <p className="mt-2 text-xs text-[var(--text-3)]">
            {data.period.lineCount} nhân viên · chi phí DN {fmtMoney(data.period.totalEmployerCost)}
          </p>
        </div>

        <StatTile
          label="Thực lãnh (Net)"
          value={fmtMoney(data.period.totalNet)}
          footnote="Tổng tiền về tài khoản NV"
        />
        <StatTile
          label="Nhân viên trên bảng"
          value={String(data.period.lineCount)}
          footnote={`${data.trend[data.trend.length - 2]?.headcount ?? 0} NV kỳ trước`}
        />
      </section>

      {/* Biểu đồ + bảng xếp hạng */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 xl:col-span-2">
          <div className="mb-3 flex items-baseline justify-between">
            <div>
              <h2 className="text-base font-semibold text-[var(--text)]">Xu hướng quỹ lương</h2>
              <p className="text-xs text-[var(--text-3)]">6 kỳ gần nhất · đơn vị VND</p>
            </div>
            <a href="#table-view" className="text-xs text-[var(--primary)] hover:underline">
              Xem bảng số liệu
            </a>
          </div>
          <TrendChart
            data={data.trend.map((t) => ({
              key: t.period,
              label: `T${Number(t.period.slice(5))}`,
              gross: t.gross,
              net: t.net,
            }))}
          />
          {/* Table view — mọi giá trị trên chart đều reachable không cần hover */}
          <details id="table-view" className="mt-3 text-xs">
            <summary className="cursor-pointer text-[var(--text-2)]">Bảng số liệu</summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-[var(--text-3)]">
                  <tr><th className="py-1">Kỳ</th><th>Gross</th><th>Net</th><th>Số NV</th></tr>
                </thead>
                <tbody className="tabular-nums text-[var(--text-2)]">
                  {data.trend.map((t) => (
                    <tr key={t.period} className="border-t border-[var(--border-soft)]">
                      <td className="py-1">{t.period}</td>
                      <td>{fmtMoney(t.gross)}</td>
                      <td>{fmtMoney(t.net)}</td>
                      <td>{t.headcount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-base font-semibold text-[var(--text)]">Top phòng ban</h2>
          <p className="mb-4 text-xs text-[var(--text-3)]">Xếp theo quỹ lương Gross</p>
          <RankedBars
            data={data.departmentBreakdown.map((d) => ({
              key: d.departmentId,
              label: d.name,
              value: d.gross,
              colorSlot: d.colorSlot,
            }))}
          />
        </div>
      </section>

      {/* Cảnh báo + việc chờ xử lý */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--text)]">Biến động bất thường</h2>
            {data.anomalies.length > 0 && (
              <Badge tone="warning">{data.anomalies.length} cảnh báo</Badge>
            )}
          </div>
          {data.anomalies.length === 0 ? (
            <p className="py-4 text-sm text-[var(--text-3)]">Không có biến động vượt ngưỡng 10%.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-soft)]">
              {data.anomalies.map((line) => (
                <li key={line.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="font-medium text-[var(--text)]">{line.employeeName}</span>
                  <span className="text-[var(--text-2)]">
                    {line.netPay - (line.anomaly?.previousNet ?? 0) > 0 ? '+' : ''}
                    {fmtMoney(line.netPay - (line.anomaly?.previousNet ?? 0))}
                    <Badge tone="danger" className="ml-2">
                      {line.anomaly && line.anomaly.deltaPercent > 0 ? '+' : ''}
                      {line.anomaly?.deltaPercent.toFixed(1)}%
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {onOpenAnomalies && (
            <Button size="sm" className="mt-3" onClick={onOpenAnomalies}>Xem tất cả</Button>
          )}
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="mb-3 text-base font-semibold text-[var(--text)]">Việc chờ xử lý</h2>
          <ul className="divide-y divide-[var(--border-soft)]">
            {data.pendingTasks.map((task) => (
              <li key={task.id}>
                <a
                  href={task.href}
                  className="flex items-center justify-between py-2.5 text-sm hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                >
                  <span className="text-[var(--text)]">{task.label}</span>
                  <Badge tone="info">{task.count}</Badge>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}

function StatTile({ label, value, footnote }: { label: string; value: string; footnote: string }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <p className="text-sm text-[var(--text-2)]">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-[var(--text)]">{value}</p>
      <p className="mt-2 text-xs text-[var(--text-3)]">{footnote}</p>
    </div>
  )
}
