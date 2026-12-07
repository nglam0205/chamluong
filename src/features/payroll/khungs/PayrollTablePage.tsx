/**
 * MÀN HÌNH 2/2 (scaffold): Bảng lương tháng.
 *
 * Cấu trúc trang: Filter row (1 hàng, scope toàn bộ) → summary strip → bảng lớn.
 * Bảng dùng DataTable chung: sticky header, sort, chọn nhiều dòng, bulk action,
 * footer tổng, phân trang, loading/empty/error.
 *
 * Nghiệp vụ:
 *  - Kỳ 'locked' -> ẩn mọi action sửa, chỉ cho xem/xuất.
 *  - Nút "Chốt kỳ" có confirm 2 bước (modal) vì là hành động không thể hoàn tác.
 *  - Dòng có anomaly được đánh dấu bằng icon + badge (không chỉ bằng màu).
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { DataTable, type Column, type SortDir } from './DataTable'
import {
  fetchPayrollLines,
  lockPeriod,
  type PayrollListResult,
} from './payroll.api'
import { fmtMoney } from './charts'
import { Badge, Button, Field } from './ui.primitives'
import { MOCK_DEPARTMENTS, ROLE_PERMISSIONS, type PayrollLine, type UserRole } from './payroll.types'

interface Props {
  period: string
  role: UserRole
  /** Trạng thái kỳ — lấy từ fetchPeriods() ở app shell; 'locked' thì khoá mọi thao tác sửa. */
  periodStatus: 'draft' | 'review' | 'locked'
  onOpenPayslip: (lineId: string) => void
  /** Toast — cắm từ app shell (AntApp.message hoặc Sonner). */
  toast: { success: (m: string) => void; error: (m: string) => void }
}

export default function PayrollTablePage({ period, role, periodStatus, onOpenPayslip, toast }: Props) {
  const permissions = ROLE_PERMISSIONS[role]
  const isLocked = periodStatus === 'locked'

  const [search, setSearch] = useState('')
  const [departmentId, setDepartmentId] = useState('all')
  const [onlyAnomaly, setOnlyAnomaly] = useState(false)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<{ key: string; dir: SortDir }>({ key: 'employeeCode', dir: 'asc' })
  const [selected, setSelected] = useState<string[]>([])
  const [result, setResult] = useState<PayrollListResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [locking, setLocking] = useState(false)
  const [confirmLock, setConfirmLock] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setResult(
        await fetchPayrollLines({
          period,
          search,
          departmentId,
          status: onlyAnomaly ? 'anomaly' : 'all',
          page,
          pageSize: 20,
          sortBy: sort.key as keyof PayrollLine,
          sortDir: sort.dir,
        }),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi không xác định')
    } finally {
      setLoading(false)
    }
  }, [period, search, departmentId, onlyAnomaly, page, sort])

  // Debounce search 300ms để không gọi API mỗi lần gõ phím.
  useEffect(() => {
    const timer = setTimeout(() => void load(), 300)
    return () => clearTimeout(timer)
  }, [load])

  const handleLock = async () => {
    setLocking(true)
    try {
      await lockPeriod(period, 'current-user')
      toast.success(`Đã chốt bảng lương kỳ ${period}`)
      setConfirmLock(false)
      void load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chốt kỳ thất bại')
    } finally {
      setLocking(false)
    }
  }

  const columns: Column<PayrollLine>[] = useMemo(
    () => [
      {
        key: 'employeeCode',
        header: 'Mã NV',
        width: '88px',
        sortable: true,
        render: (row) => <span className="tabular-nums text-[var(--text-2)]">{row.employeeCode}</span>,
      },
      {
        key: 'employeeName',
        header: 'Nhân viên',
        sortable: true,
        stickyLeft: false,
        render: (row) => (
          <button
            type="button"
            onClick={() => onOpenPayslip(row.id)}
            className="text-left font-medium text-[var(--text)] hover:text-[var(--primary)] hover:underline"
          >
            {row.employeeName}
            {row.anomaly && (
              <Badge tone="warning" className="ml-2">
                <span aria-hidden="true">⚠</span> biến động
              </Badge>
            )}
          </button>
        ),
      },
      {
        key: 'departmentName',
        header: 'Phòng ban',
        sortable: true,
        render: (row) => <span className="text-[var(--text-2)]">{row.departmentName}</span>,
      },
      {
        key: 'gross',
        header: 'Gross',
        align: 'right',
        sortable: true,
        render: (row) => <Money value={row.gross} />,
      },
      {
        key: 'totalEmployeeInsurance',
        header: 'BH (NLĐ)',
        align: 'right',
        sortable: true,
        render: (row) => <Money value={-row.totalEmployeeInsurance} muted />,
      },
      {
        key: 'personalIncomeTax',
        header: 'Thuế TNCN',
        align: 'right',
        sortable: true,
        render: (row) => <Money value={-row.personalIncomeTax} muted />,
      },
      {
        key: 'advances',
        header: 'Tạm ứng',
        align: 'right',
        sortable: true,
        render: (row) => <Money value={-row.advances} muted />,
      },
      {
        key: 'netPay',
        header: 'Thực lãnh',
        align: 'right',
        sortable: true,
        render: (row) => <Money value={row.netPay} strong />,
      },
      {
        key: 'employerCost',
        header: 'Chi phí DN',
        align: 'right',
        sortable: true,
        render: (row) => <Money value={row.employerCost} muted />,
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
        width: '48px',
        render: (row) => (
          <Button size="sm" variant="ghost" aria-label={`Xem phiếu lương của ${row.employeeName}`} onClick={() => onOpenPayslip(row.id)}>
            ⋯
          </Button>
        ),
      },
    ],
    [onOpenPayslip],
  )

  const summary = result?.summary

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-3)]">Tính lương</p>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--text)]">
            Bảng lương tháng {period.slice(5)}/{period.slice(0, 4)}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isLocked ? (
            <Badge tone="success"><span aria-hidden="true">🔒</span> Kỳ đã chốt — chỉ xem</Badge>
          ) : (
            <>
              <Button variant="secondary" disabled={isLocked}>Nhập chấm công</Button>
              <Button variant="secondary">Xuất Excel</Button>
              {permissions.canLockPeriod && (
                <Button variant="primary" onClick={() => setConfirmLock(true)}>
                  Chốt kỳ lương
                </Button>
              )}
            </>
          )}
        </div>
      </header>

      {/* Filter row — một hàng duy nhất, scope mọi thứ bên dưới */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <div className="min-w-[240px] flex-1">
          <Field
            label="Tìm nhân viên"
            placeholder="Tên hoặc mã NV…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            hint="Tìm theo tên hoặc mã, không phân biệt hoa thường"
          />
        </div>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--text-2)]">
          Phòng ban
          <select
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40"
          >
            <option value="all">Tất cả phòng ban</option>
            {MOCK_DEPARTMENTS.map((dept) => (
              <option key={dept.id} value={dept.id}>{dept.name}</option>
            ))}
          </select>
        </label>
        <label className="flex h-10 items-center gap-2 text-sm text-[var(--text-2)]">
          <input
            type="checkbox"
            checked={onlyAnomaly}
            onChange={(e) => {
              setOnlyAnomaly(e.target.checked)
              setPage(1)
            }}
            className="h-4 w-4 accent-[var(--primary)]"
          />
          Chỉ dòng biến động
        </label>
      </div>

      {/* Summary strip — 3 số tổng của tập đã lọc, không phải của cả kỳ */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <SummaryCell label="Số nhân viên" value={String(summary.headcount)} />
          <SummaryCell label="Tổng Gross" value={fmtMoney(summary.gross)} />
          <SummaryCell label="Tổng Net" value={fmtMoney(summary.net)} />
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <DataTable
          rows={result?.lines ?? []}
          columns={columns}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={() => void load()}
          emptyTitle="Chưa có dữ liệu lương"
          emptyDescription="Nhập chấm công hoặc bấm 'Tính lương' để tạo bảng lương cho kỳ này."
          emptyAction={<Button variant="primary">Tính lương kỳ này</Button>}
          selectable={permissions.canEditPayroll && !isLocked}
          selectedKeys={selected}
          onSelectedChange={setSelected}
          sort={sort}
          onSortChange={(next) => {
            setSort(next)
            setPage(1)
          }}
          page={page}
          pageSize={20}
          total={result?.total ?? 0}
          onPageChange={setPage}
          bulkActions={(count) => (
            <>
              <Button size="sm">Xuất phiếu lương ({count})</Button>
              <Button size="sm">Gửi email</Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Bỏ chọn</Button>
            </>
          )}
          footer={
            summary && (
              <>
                <td className="px-3 py-2.5" />
                <td className="px-3 py-2.5 text-[var(--text-2)]" colSpan={2}>Tổng cộng ({summary.headcount} NV)</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{fmtMoney(summary.gross)}</td>
                <td colSpan={4} className="px-3 py-2.5 text-center text-xs font-normal text-[var(--text-3)]">
                  — khấu trừ chi tiết ở từng dòng —
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{fmtMoney(summary.net)}</td>
                <td colSpan={2} />
              </>
            )
          }
        />
      </div>
      {/* Modal xác nhận chốt kỳ — hành động không thể hoàn tác */}
      {confirmLock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="lock-title">
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl">
            <h2 id="lock-title" className="text-base font-semibold text-[var(--text)]">Chốt bảng lương kỳ {period}?</h2>
            <p className="mt-2 text-sm text-[var(--text-2)]">
              Sau khi chốt, bảng lương bị khoá — không thể sửa, chỉ có thể xuất báo cáo.
              Hành động này được ghi vào audit log.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button onClick={() => setConfirmLock(false)}>Huỷ</Button>
              <Button variant="primary" loading={locking} onClick={() => void handleLock()}>
                Chốt kỳ
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Money({ value, strong = false, muted = false }: { value: number; strong?: boolean; muted?: boolean }) {
  const negative = value < 0
  return (
    <span
      className={`tabular-nums ${strong ? 'font-semibold text-[var(--text)]' : muted ? 'text-[var(--text-2)]' : 'text-[var(--text)]'}`}
      style={{ fontVariantNumeric: 'tabular-nums' }}
    >
      {negative ? '−' : ''}
      {fmtMoney(Math.abs(value))}
    </span>
  )
}

function SummaryCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
      <p className="text-xs text-[var(--text-3)]">{label}</p>
      <p className="mt-0.5 text-lg font-semibold text-[var(--text)]">{value}</p>
    </div>
  )
}
