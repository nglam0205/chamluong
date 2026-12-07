/**
 * Kiểu dữ liệu & mock data KHUNG cho hệ thống payroll VN.
 *
 * FILE NÀY CHỈ LÀ KHUNG (scaffold) — chưa nối API, chưa nối IndexedDB.
 * TODO: thay các hàm trong payroll.api.ts bằng service thật khi có backend.
 *
 * Lưu ý về thiết kế dữ liệu:
 *  - Tiền lương VN là số nguyên (VND), KHÔNG dùng float. Mọi số tiền ở đây đều là số nguyên.
 *  - Cấu hình BHXH/thuế được ĐÓNG GÓI theo kỳ (periodConfig snapshot) để audit:
 *    sửa cấu hình tháng 6 không được tính lại lương tháng 1.
 *  - Chốt kỳ (status = 'locked') thì mọi thao tác sửa bị chặn ở lớp service.
 */

// ─────────────────────────────────────────────────────────────────────────────
// 1. Danh mục & cấu hình
// ─────────────────────────────────────────────────────────────────────────────

export type EmployeeStatus = 'active' | 'probation' | 'paused' | 'terminated'
export type PayrollPeriodStatus = 'draft' | 'review' | 'locked'
export type ContractType = 'indefinite' | 'fixed' | 'seasonal'

export interface Department {
  id: string
  name: string
  parentId?: string
  colorSlot: number // index vào categoricalColor() — cố định theo phòng ban, không theo rank
}

export interface Employee {
  id: string
  code: string // NV-001
  fullName: string
  email: string
  departmentId: string
  status: EmployeeStatus
  joinedAt: string // YYYY-MM-DD
  baseSalary: number // lương chính, VND/tháng
  allowance: number // phụ cấp cố định
  dependents: number // số người phụ thuộc (giảm trừ)
  bankAccount?: string
  avatarColorSlot: number
}

export interface Contract {
  id: string
  employeeId: string
  type: ContractType
  startDate: string
  endDate?: string
  salary: number
}

/**
 * Cấu hình BHXH/BHYT/BHTN — KHÔNG hard-code.
 * Tỷ lệ được lưu theo từng kỳ (snapshot), đơn vị là phần trăm (%).
 * Ví dụ mặc định theo Luật BHXH 2014: NLĐ 8/1.5/1 = 10.5%, DN 17/3/1 = 21%.
 */
export interface InsuranceConfig {
  baseSalaryCap: number // trần tiền lương đóng BHXH (hiện tại 20 × lương cơ sở)
  employee: { social: number; health: number; unemployment: number }
  employer: { social: number; health: number; unemployment: number }
  /** BHTN miễn cho NLĐ trên tuổi hưu — để service xử lý ở bước tính. */
  unemploymentExemptAboveAge?: number
}

/** Bậc thuế lũy tiến từng phần (Thông tư 111/2013). Thuế suất là % của phần exceeds. */
export interface TaxBracket {
  from: number
  to: number | null // null = vô hạn
  rate: number
}

export interface TaxConfig {
  personalDeduction: number // giảm trừ bản thân, VND/tháng (11 triệu)
  dependentDeduction: number // giảm trừ mỗi NPT (4,4 triệu)
  brackets: TaxBracket[]
  /** Khấu trừ khác (đóng góp từ thiện...) — để mở rộng. */
  otherDeductions?: number
}

export interface PayrollPeriodConfig {
  period: string // YYYY-MM
  statutoryBaseSalary: number // lương cơ sở Chính phủ (2.340.000 từ 07/2024)
  insurance: InsuranceConfig
  tax: TaxConfig
  overtimeMultiplierWeekday: number // 1.5
  overtimeMultiplierWeekend: number // 2.0
  overtimeMultiplierHoliday: number // 3.0
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Chấm công & các khoản tăng giảm
// ─────────────────────────────────────────────────────────────────────────────

export type OvertimeType = 'weekday' | 'weekend' | 'holiday'
export type AllowanceType = 'fixed' | 'meal' | 'transport' | 'seniority' | 'other'
export type DeductionType = 'advance' | 'penalty' | 'loan' | 'union_fee' | 'other'

export interface AttendanceRecord {
  id: string
  employeeId: string
  date: string
  checkIn?: string
  checkOut?: string
  standardMinutes: number
  workedMinutes: number
  lateMinutes: number
  earlyLeaveMinutes: number
  leaveType?: 'annual' | 'sick' | 'unpaid' | 'other'
  source: 'manual' | 'excel_import' | 'device'
}

export interface OvertimeRecord {
  id: string
  employeeId: string
  date: string
  hours: number
  type: OvertimeType
  approvedBy: string
  note?: string
}

export interface AllowanceRecord {
  id: string
  employeeId: string
  period: string
  type: AllowanceType
  name: string
  amount: number
  taxable: boolean // phụ cấp chịu thuế hay không — ảnh hưởng thuế TNCN
}

export interface DeductionRecord {
  id: string
  employeeId: string
  period: string
  type: DeductionType
  name: string
  amount: number
  /** Tạm ứng trừ dần: tracking số còn nợ để không trừ quá tay. */
  remaining?: number
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Kết quả tính lương (gross -> net)
// ─────────────────────────────────────────────────────────────────────────────

/** Một dòng trong bảng lương tháng — những gì người dùng thấy trên UI. */
export interface PayrollLine {
  id: string
  period: string
  employeeId: string
  employeeCode: string
  employeeName: string
  departmentName: string

  // Thu nhập
  baseSalary: number
  allowance: number
  overtimePay: number
  bonus: number
  gross: number

  // Khấu trừ BHXH (phần NLĐ)
  socialInsurance: number // 8%
  healthInsurance: number // 1.5%
  unemploymentInsurance: number // 1%
  totalEmployeeInsurance: number

  // Thuế
  taxableIncome: number // thu nhập chịu thuế sau giảm trừ
  personalIncomeTax: number

  // Khấu trừ khác
  advances: number
  otherDeductions: number
  totalDeductions: number

  netPay: number
  employerCost: number // gross + phần DN đóng BH — chi phí thật của công ty

  /** Cảnh báo biến động > ngưỡng so với kỳ trước (tính ở lớp service). */
  anomaly?: { previousNet: number; deltaPercent: number }
}

export interface PayrollPeriod {
  period: string
  status: PayrollPeriodStatus
  lineCount: number
  totalGross: number
  totalNet: number
  totalEmployerCost: number
  config: PayrollPeriodConfig
  lockedAt?: string
  lockedBy?: string
  closedAt?: string
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Audit log & phân quyền
// ─────────────────────────────────────────────────────────────────────────────

export type UserRole = 'admin' | 'accountant' | 'viewer'

export interface AuditEntry {
  id: string
  at: string // ISO
  actorId: string
  actorName: string
  action: 'create' | 'update' | 'delete' | 'lock' | 'unlock' | 'export' | 'import' | 'approve'
  entity: 'employee' | 'payroll' | 'config' | 'attendance' | 'template'
  entityId: string
  /** Chỉ lưu diff của field thay đổi — không log toàn bộ bản ghi (tránh lộ PII). */
  changes?: { field: string; before: unknown; after: unknown }[]
  ip?: string
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Mock data — đủ thực tế để xem UI, KHÔNG phải số thật để tính lương
// ─────────────────────────────────────────────────────────────────────────────

export const MOCK_DEPARTMENTS: Department[] = [
  { id: 'dept-it', name: 'Công nghệ', colorSlot: 0 },
  { id: 'dept-sales', name: 'Kinh doanh', colorSlot: 1 },
  { id: 'dept-hr', name: 'Nhân sự', colorSlot: 2 },
  { id: 'dept-fin', name: 'Tài chính', colorSlot: 3 },
  { id: 'dept-ops', name: 'Vận hành', colorSlot: 4 },
]

export const MOCK_EMPLOYEES: Employee[] = [
  { id: 'emp-01', code: 'NV-001', fullName: 'Nguyễn Văn An', email: 'an.nv@acme.vn', departmentId: 'dept-it', status: 'active', joinedAt: '2022-03-01', baseSalary: 32_000_000, allowance: 2_000_000, dependents: 1, avatarColorSlot: 0 },
  { id: 'emp-02', code: 'NV-002', fullName: 'Trần Thị Bình', email: 'binh.tt@acme.vn', departmentId: 'dept-sales', status: 'active', joinedAt: '2021-07-15', baseSalary: 24_000_000, allowance: 3_500_000, dependents: 0, avatarColorSlot: 1 },
  { id: 'emp-03', code: 'NV-003', fullName: 'Lê Hoàng Châu', email: 'chau.lh@acme.vn', departmentId: 'dept-it', status: 'active', joinedAt: '2023-01-10', baseSalary: 28_000_000, allowance: 1_000_000, dependents: 2, avatarColorSlot: 2 },
  { id: 'emp-04', code: 'NV-004', fullName: 'Phạm Minh Dũng', email: 'dung.pm@acme.vn', departmentId: 'dept-ops', status: 'probation', joinedAt: '2026-10-01', baseSalary: 18_000_000, allowance: 0, dependents: 0, avatarColorSlot: 3 },
  { id: 'emp-05', code: 'NV-005', fullName: 'Võ Thị É', email: 'e.vt@acme.vn', departmentId: 'dept-hr', status: 'active', joinedAt: '2020-05-20', baseSalary: 21_000_000, allowance: 1_500_000, dependents: 1, avatarColorSlot: 4 },
  { id: 'emp-06', code: 'NV-006', fullName: 'Đặng Văn Phong', email: 'phong.dv@acme.vn', departmentId: 'dept-fin', status: 'active', joinedAt: '2019-11-05', baseSalary: 35_000_000, allowance: 2_000_000, dependents: 3, avatarColorSlot: 5 },
  { id: 'emp-07', code: 'NV-007', fullName: 'Bùi Thuỳ Giang', email: 'giang.bt@acme.vn', departmentId: 'dept-sales', status: 'active', joinedAt: '2024-02-19', baseSalary: 19_000_000, allowance: 4_000_000, dependents: 0, avatarColorSlot: 6 },
  { id: 'emp-08', code: 'NV-008', fullName: 'Hoàng Văn Hùng', email: 'hung.hv@acme.vn', departmentId: 'dept-ops', status: 'paused', joinedAt: '2023-08-14', baseSalary: 16_000_000, allowance: 500_000, dependents: 1, avatarColorSlot: 7 },
]

/** Cấu hình mẫu: lương cơ sở 2.34tr (từ 07/2024), giảm trừ 11tr / 4.4tr. */
export const MOCK_CONFIG: PayrollPeriodConfig = {
  period: '2026-11',
  statutoryBaseSalary: 2_340_000,
  insurance: {
    baseSalaryCap: 20 * 2_340_000, // 46.8 triệu
    employee: { social: 8, health: 1.5, unemployment: 1 },
    employer: { social: 17, health: 3, unemployment: 1 },
  },
  tax: {
    personalDeduction: 11_000_000,
    dependentDeduction: 4_400_000,
    brackets: [
      { from: 0, to: 5_000_000, rate: 5 },
      { from: 5_000_000, to: 10_000_000, rate: 10 },
      { from: 10_000_000, to: 18_000_000, rate: 15 },
      { from: 18_000_000, to: 32_000_000, rate: 20 },
      { from: 32_000_000, to: 52_000_000, rate: 25 },
      { from: 52_000_000, to: 80_000_000, rate: 30 },
      { from: 80_000_000, to: null, rate: 35 },
    ],
  },
  overtimeMultiplierWeekday: 1.5,
  overtimeMultiplierWeekend: 2,
  overtimeMultiplierHoliday: 3,
}

/**
 * Mock dòng lương — số đã tính sẵn để UI hiển thị ngay (không dùng để audit).
 * TODO: thay bằng computePayrollLine() trong payroll.calc.ts khi có API.
 */
export const MOCK_PAYROLL_LINES: PayrollLine[] = [
  mkLine('emp-01', 'NV-001', 'Nguyễn Văn An', 'Công nghệ', 32_000_000, 2_000_000, 3_200_000, 2_000_000, 1, 3_000_000, 12.4),
  mkLine('emp-02', 'NV-002', 'Trần Thị Bình', 'Kinh doanh', 24_000_000, 3_500_000, 1_800_000, 1_500_000, 0, 0, -2.1),
  mkLine('emp-03', 'NV-003', 'Lê Hoàng Châu', 'Công nghệ', 28_000_000, 1_000_000, 4_800_000, 0, 2, 1_200_000, 4.8),
  mkLine('emp-04', 'NV-004', 'Phạm Minh Dũng', 'Vận hành', 18_000_000, 0, 900_000, 0, 0, 2_000_000, 0.3),
  mkLine('emp-05', 'NV-005', 'Võ Thị É', 'Nhân sự', 21_000_000, 1_500_000, 1_200_000, 500_000, 1, 0, -1.2),
  mkLine('emp-06', 'NV-006', 'Đặng Văn Phong', 'Tài chính', 35_000_000, 2_000_000, 0, 0, 3, 0, 0.6),
  mkLine('emp-07', 'NV-007', 'Bùi Thuỳ Giang', 'Kinh doanh', 19_000_000, 4_000_000, 2_400_000, 3_000_000, 0, 500_000, 15.7),
  mkLine('emp-08', 'NV-008', 'Hoàng Văn Hùng', 'Vận hành', 16_000_000, 500_000, 0, 0, 1, 0, 0),
]

/** Hàm tạo mock rút gọn — chỉ để giữ file mock gọn, không dùng trong production. */
function mkLine(
  employeeId: string,
  employeeCode: string,
  employeeName: string,
  departmentName: string,
  baseSalary: number,
  allowance: number,
  overtimePay: number,
  bonus: number,
  dependents: number,
  advances: number,
  deltaPercent: number,
): PayrollLine {
  // Trần BHXH 46.8tr — các lương mock đều dưới trần nên lấy gross làm base.
  const gross = baseSalary + allowance + overtimePay + bonus
  const insuranceBase = Math.min(gross, 46_800_000)
  const socialInsurance = Math.round(insuranceBase * 0.08)
  const healthInsurance = Math.round(insuranceBase * 0.015)
  const unemploymentInsurance = Math.round(insuranceBase * 0.01)
  const totalEmployeeInsurance = socialInsurance + healthInsurance + unemploymentInsurance

  // Giảm trừ: bản thân + NPT. TODO: thuế TNCN thực tế tính lũy tiến từng phần,
  // xem payroll.calc.ts (sẽ viết ở phase sau). Ở đây dùng công thức rút gọn để mock.
  const deduction = 11_000_000 + dependents * 4_400_000
  const taxableIncome = Math.max(0, gross - totalEmployeeInsurance - deduction)
  // Ước nhanh bằng bậc trung tâm — CHỈ để có số hiển thị, không đúng 100%.
  const personalIncomeTax = Math.round(taxableIncome * (taxableIncome > 32_000_000 ? 0.2 : taxableIncome > 18_000_000 ? 0.15 : taxableIncome > 10_000_000 ? 0.1 : 0.05))
  const otherDeductions = 0
  const totalDeductions = totalEmployeeInsurance + personalIncomeTax + advances + otherDeductions
  const netPay = gross - totalDeductions
  const previousNet = deltaPercent === 0 ? netPay : Math.round(netPay / (1 + deltaPercent / 100))

  return {
    id: `line-${employeeId}`,
    period: '2026-11',
    employeeId,
    employeeCode,
    employeeName,
    departmentName,
    baseSalary,
    allowance,
    overtimePay,
    bonus,
    gross,
    socialInsurance,
    healthInsurance,
    unemploymentInsurance,
    totalEmployeeInsurance,
    taxableIncome,
    personalIncomeTax,
    advances,
    otherDeductions,
    totalDeductions,
    netPay,
    employerCost: gross + Math.round(insuranceBase * 0.21),
    anomaly: deltaPercent >= 10 || deltaPercent <= -10 ? { previousNet, deltaPercent } : undefined,
  }
}

/** Xu hướng quỹ lương 6 kỳ gần nhất — DÙNG CHO BIỂU ĐỒ TRONG DASHBOARD. */
export const MOCK_TREND = [
  { period: '2026-06', gross: 148_200_000, net: 118_100_000, headcount: 7 },
  { period: '2026-07', gross: 152_800_000, net: 121_600_000, headcount: 7 },
  { period: '2026-08', gross: 149_500_000, net: 119_400_000, headcount: 8 },
  { period: '2026-09', gross: 161_300_000, net: 128_700_000, headcount: 8 },
  { period: '2026-10', gross: 158_900_000, net: 126_800_000, headcount: 8 },
  { period: '2026-11', gross: 167_450_000, net: 132_940_000, headcount: 8 },
]

export const MOCK_PERIODS: PayrollPeriod[] = [
  { period: '2026-09', status: 'locked', lineCount: 8, totalGross: 161_300_000, totalNet: 128_700_000, totalEmployerCost: 195_000_000, config: { ...MOCK_CONFIG, period: '2026-09' }, lockedAt: '2026-10-05T09:12:00Z', lockedBy: 'Trưởng phòng HC' },
  { period: '2026-10', status: 'locked', lineCount: 8, totalGross: 158_900_000, totalNet: 126_800_000, totalEmployerCost: 192_100_000, config: { ...MOCK_CONFIG, period: '2026-10' }, lockedAt: '2026-11-04T15:30:00Z', lockedBy: 'Trưởng phòng HC' },
  { period: '2026-11', status: 'review', lineCount: 8, totalGross: 167_450_000, totalNet: 132_940_000, totalEmployerCost: 202_600_000, config: MOCK_CONFIG },
]

/** Quyền mặc định theo role — dùng để ẩn/đ-disable action trên UI. */
export const ROLE_PERMISSIONS: Record<UserRole, { canEditPayroll: boolean; canLockPeriod: boolean; canSeeAllSalary: boolean; canManageConfig: boolean }> = {
  admin: { canEditPayroll: true, canLockPeriod: true, canSeeAllSalary: true, canManageConfig: true },
  accountant: { canEditPayroll: true, canLockPeriod: false, canSeeAllSalary: true, canManageConfig: false },
  viewer: { canEditPayroll: false, canLockPeriod: false, canSeeAllSalary: false, canManageConfig: false },
}
