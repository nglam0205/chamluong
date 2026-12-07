/**
 * API service KHUNG — mọi gọi dữ liệu đều đi qua đây.
 * Không bịa endpoint: toàn bộ là TODO, trả về mock data để chạy UI ngay.
 * Khi có backend, chỉ sửa file này — component không đổi.
 */

import {
  MOCK_CONFIG,
  MOCK_DEPARTMENTS,
  MOCK_EMPLOYEES,
  MOCK_PAYROLL_LINES,
  MOCK_PERIODS,
  MOCK_TREND,
  type Department,
  type Employee,
  type PayrollLine,
  type PayrollPeriod,
  type PayrollPeriodConfig,
} from './payroll.types'

function delay<T>(value: T, ms = 250): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}

export interface DashboardSnapshot {
  period: PayrollPeriod
  trend: typeof MOCK_TREND
  departmentBreakdown: { departmentId: string; name: string; gross: number; headcount: number; colorSlot: number }[]
  anomalies: PayrollLine[]
  pendingTasks: { id: string; label: string; count: number; href: string }[]
}

/** GET /api/dashboard?period=YYYY-MM — TODO: cần API thật. */
export async function fetchDashboard(period: string): Promise<DashboardSnapshot> {
  void period
  const byDept = MOCK_DEPARTMENTS.map((dept: Department) => {
    const lines = MOCK_PAYROLL_LINES.filter((line) => line.departmentName === dept.name)
    return {
      departmentId: dept.id,
      name: dept.name,
      gross: lines.reduce((sum, line) => sum + line.gross, 0),
      headcount: lines.length,
      colorSlot: dept.colorSlot,
    }
  }).sort((a, b) => b.gross - a.gross)

  return delay({
    period: MOCK_PERIODS[2],
    trend: MOCK_TREND,
    departmentBreakdown: byDept,
    anomalies: MOCK_PAYROLL_LINES.filter((line) => line.anomaly),
    pendingTasks: [
      { id: 'task-ot', label: 'Phiếu tăng ca chờ duyệt', count: 3, href: '/overtime' },
      { id: 'task-emp', label: 'Hồ sơ nhân viên thiếu thông tin', count: 2, href: '/employees' },
      { id: 'task-import', label: 'Chấm công nhập từ Excel chưa đối soát', count: 1, href: '/attendance' },
    ],
  })
}

export interface PayrollListQuery {
  period: string
  search?: string
  departmentId?: string
  status?: 'all' | 'anomaly'
  page?: number
  pageSize?: number
  sortBy?: keyof PayrollLine
  sortDir?: 'asc' | 'desc'
}

export interface PayrollListResult {
  lines: PayrollLine[]
  total: number
  page: number
  pageSize: number
  summary: { headcount: number; gross: number; net: number }
}

/**
 * GET /api/payroll/periods/:period/lines?search&department&sort&page
 * TODO: cần API thật. Hiện lọc/sort/phân trang ở client để scaffold chạy được.
 */
export async function fetchPayrollLines(query: PayrollListQuery): Promise<PayrollListResult> {
  const {
    search = '',
    departmentId,
    status = 'all',
    page = 1,
    pageSize = 20,
    sortBy = 'employeeCode',
    sortDir = 'asc',
  } = query

  let lines = [...MOCK_PAYROLL_LINES]
  const term = search.trim().toLowerCase()
  if (term) {
    lines = lines.filter(
      (line) =>
        line.employeeName.toLowerCase().includes(term) ||
        line.employeeCode.toLowerCase().includes(term),
    )
  }
  if (departmentId && departmentId !== 'all') {
    const dept = MOCK_DEPARTMENTS.find((d) => d.id === departmentId)
    if (dept) lines = lines.filter((line) => line.departmentName === dept.name)
  }
  if (status === 'anomaly') lines = lines.filter((line) => !!line.anomaly)
  lines.sort((a, b) => {
    const av = a[sortBy]
    const bv = b[sortBy]
    const result = typeof av === 'number' && typeof bv === 'number'
      ? av - bv
      : String(av ?? '').localeCompare(String(bv ?? ''), 'vi')
    return sortDir === 'asc' ? result : -result
  })

  const total = lines.length
  const start = (page - 1) * pageSize
  return delay({
    lines: lines.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    summary: {
      headcount: total,
      gross: lines.reduce((sum, line) => sum + line.gross, 0),
      net: lines.reduce((sum, line) => sum + line.netPay, 0),
    },
  })
}

/** GET /api/payroll/periods — TODO: cần API thật. */
export async function fetchPeriods(): Promise<PayrollPeriod[]> {
  return delay(MOCK_PERIODS)
}

/** GET /api/payroll/periods/:period/config — TODO: cần API thật. */
export async function fetchPeriodConfig(period: string): Promise<PayrollPeriodConfig> {
  return delay({ ...MOCK_CONFIG, period })
}

/** GET /api/employees — TODO: cần API thật. */
export async function fetchEmployees(): Promise<Employee[]> {
  return delay(MOCK_EMPLOYEES)
}

/**
 * POST /api/payroll/periods/:period/lock
 * TODO: cần API thật + kiểm tra quyền + ghi audit log ở BE.
 * Sau khi lock, mọi PUT/DELETE bị từ chối (idempotent).
 */
export async function lockPeriod(period: string, actorId: string): Promise<void> {
  void period
  void actorId
  await delay(null)
  // TODO: gọi API và refresh cache/query.
}

/** POST /api/payroll/periods/:period/recalculate — TODO: cần API thật. */
export async function recalculatePeriod(period: string): Promise<void> {
  void period
  await delay(null)
}

/** GET /api/payroll/periods/:period/lines/:id/export?format=pdf|xlsx — TODO: cần API thật. */
export async function exportPayslip(lineId: string, format: 'pdf' | 'xlsx'): Promise<Blob> {
  void lineId
  void format
  // TODO: thay bằng fetch() rồi response.blob()
  return new Blob([], { type: 'application/octet-stream' })
}
