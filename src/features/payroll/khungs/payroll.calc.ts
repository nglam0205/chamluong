/**
 * Lớp NGHIỆP VỤ thuần (pure functions) — không import React, không import DOM.
 * Nhờ vậy có thể unit-test bằng vitest và tái sử dụng cho job tính lương phía server.
 *
 * Công thức lương VN (gross -> net) gồm 3 tầng:
 *   1. Gross = lương chính + phụ cấp + OT + thưởng
 *   2. Khấu trừ BHXH/BHYT/BHTN phần NLĐ (tính trên "tiền lương đóng BH", có trần)
 *   3. Thuế TNCN lũy tiến TỪNG PHẦN trên thu nhập tính thuế
 *        thu nhập tính thuế = gross - BH NLĐ - giảm trừ gia cảnh - phần miễn thuế
 *
 * Lưu ý nghiệp vụ quan trọng:
 *  - "Tiền lương đóng BHXH" KHÔNG nhất thiết = gross. Phụ cấp ăn ca, xăng xe,
 *    điện thoại thường bị loại khỏi base đóng BH (theo quy chế từng công ty +
 *    hướng dẫn của BHXH). Ở đây ta cho phép truyền `insuranceBase` riêng.
 *  - OT và thưởng KHÔNG đóng BHXH nhưng VẪN chịu thuế TNCN.
 *  - Trần đóng BH = 20 × lương cơ sở (BHXH) và 20 × lương tối thiểu vùng (BHTN);
 *    ở bản khung này gộp chung 1 trần để đơn giản, TODO: tách trần BHTN.
 */

import type { InsuranceConfig, PayrollLine, PayrollPeriodConfig, TaxBracket } from './payroll.types'

export interface PayrollInput {
  employeeId: string
  employeeCode: string
  employeeName: string
  departmentName: string
  period: string
  baseSalary: number
  allowance: number // tổng phụ cấp chịu thuế
  nonTaxableAllowance?: number // phụ cấp KHÔNG chịu thuế (ăn ca, trang phục...)
  overtimePay: number
  bonus: number
  dependents: number
  advances?: number
  otherDeductions?: number
  /** Tiền lương làm căn cứ đóng BH. Mặc định = lương chính (KHÔNG gồm OT/thưởng). */
  insuranceBase?: number
}

const clampMoney = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0

/** BHXH/BHYT/BHTN phần NLĐ — trả về từng khoản để hiển thị minh bạch trên phiếu lương. */
export function calcEmployeeInsurance(
  insuranceBase: number,
  config: InsuranceConfig,
): { social: number; health: number; unemployment: number; total: number } {
  // Trần đóng: phần vượt trần không tính BH.
  const base = Math.min(clampMoney(insuranceBase), config.baseSalaryCap)
  const social = Math.round((base * config.employee.social) / 100)
  const health = Math.round((base * config.employee.health) / 100)
  const unemployment = Math.round((base * config.employee.unemployment) / 100)
  return { social, health, unemployment, total: social + health + unemployment }
}

/** Phần DN đóng — dùng cho báo cáo chi phí, KHÔNG trừ vào lương NLĐ. */
export function calcEmployerInsurance(
  insuranceBase: number,
  config: InsuranceConfig,
): { social: number; health: number; unemployment: number; total: number } {
  const base = Math.min(clampMoney(insuranceBase), config.baseSalaryCap)
  const social = Math.round((base * config.employer.social) / 100)
  const health = Math.round((base * config.employer.health) / 100)
  const unemployment = Math.round((base * config.employer.unemployment) / 100)
  return { social, health, unemployment, total: social + health + unemployment }
}

/**
 * Thuế TNCN lũy tiến TỪNG PHẦN (không phải thuế suất phẳng theo bậc cao nhất).
 * Ví dụ thu nhập tính thuế 12tr: 5tr × 5% + 5tr × 10% + 2tr × 15% = 1.050.000.
 */
export function calcProgressiveTax(taxableIncome: number, brackets: TaxBracket[]): number {
  const income = clampMoney(taxableIncome)
  let tax = 0
  for (const bracket of brackets) {
    if (income <= bracket.from) break
    const upper = bracket.to === null ? income : Math.min(income, bracket.to)
    const amountInBracket = Math.max(0, upper - bracket.from)
    tax += (amountInBracket * bracket.rate) / 100
  }
  return Math.round(tax)
}

/** Tính 1 dòng lương từ input thô + cấu hình kỳ. */
export function computePayrollLine(input: PayrollInput, config: PayrollPeriodConfig): PayrollLine {
  const baseSalary = clampMoney(input.baseSalary)
  const allowance = clampMoney(input.allowance)
  const nonTaxableAllowance = clampMoney(input.nonTaxableAllowance ?? 0)
  const overtimePay = clampMoney(input.overtimePay)
  const bonus = clampMoney(input.bonus)

  // Gross trả cho NLĐ: gồm cả phụ cấp không chịu thuế (vẫn là tiền họ nhận).
  const gross = baseSalary + allowance + nonTaxableAllowance + overtimePay + bonus

  // Căn cứ đóng BH: mặc định lương chính, KHÔNG gồm OT/thưởng.
  const insuranceBase = input.insuranceBase ?? baseSalary
  const employeeIns = calcEmployeeInsurance(insuranceBase, config.insurance)
  const employerIns = calcEmployerInsurance(insuranceBase, config.insurance)

  // Thu nhập chịu thuế = gross - BH NLĐ - phần miễn thuế - giảm trừ gia cảnh.
  const deduction =
    config.tax.personalDeduction + Math.max(0, input.dependents) * config.tax.dependentDeduction
  const taxableIncome = Math.max(0, gross - employeeIns.total - nonTaxableAllowance - deduction)
  const personalIncomeTax = calcProgressiveTax(taxableIncome, config.tax.brackets)

  const advances = clampMoney(input.advances ?? 0)
  const otherDeductions = clampMoney(input.otherDeductions ?? 0)
  const totalDeductions = employeeIns.total + personalIncomeTax + advances + otherDeductions
  const netPay = gross - totalDeductions

  return {
    id: `line-${input.period}-${input.employeeId}`,
    period: input.period,
    employeeId: input.employeeId,
    employeeCode: input.employeeCode,
    employeeName: input.employeeName,
    departmentName: input.departmentName,
    baseSalary,
    allowance: allowance + nonTaxableAllowance,
    overtimePay,
    bonus,
    gross,
    socialInsurance: employeeIns.social,
    healthInsurance: employeeIns.health,
    unemploymentInsurance: employeeIns.unemployment,
    totalEmployeeInsurance: employeeIns.total,
    taxableIncome,
    personalIncomeTax,
    advances,
    otherDeductions,
    totalDeductions,
    netPay,
    employerCost: gross + employerIns.total,
  }
}

/** Tổng hợp bảng lương để hiển thị trên header bảng. */
export function summarizePayroll(lines: PayrollLine[]) {
  return lines.reduce(
    (acc, line) => ({
      headcount: acc.headcount + 1,
      gross: acc.gross + line.gross,
      net: acc.net + line.netPay,
      tax: acc.tax + line.personalIncomeTax,
      insurance: acc.insurance + line.totalEmployeeInsurance,
      employerCost: acc.employerCost + line.employerCost,
    }),
    { headcount: 0, gross: 0, net: 0, tax: 0, insurance: 0, employerCost: 0 },
  )
}

/**
 * Gắn cảnh báo bất thường: net thay đổi > threshold% so với kỳ trước.
 * Ngưỡng mặc định 10% — cấu hình được ở Settings.
 */
export function attachAnomalies(
  current: PayrollLine[],
  previous: PayrollLine[],
  thresholdPercent = 10,
): PayrollLine[] {
  const prevByEmployee = new Map(previous.map((line) => [line.employeeId, line.netPay]))
  return current.map((line) => {
    const previousNet = prevByEmployee.get(line.employeeId)
    if (!previousNet || previousNet <= 0) return line
    const deltaPercent = ((line.netPay - previousNet) / previousNet) * 100
    if (Math.abs(deltaPercent) < thresholdPercent) return line
    return { ...line, anomaly: { previousNet, deltaPercent } }
  })
}
