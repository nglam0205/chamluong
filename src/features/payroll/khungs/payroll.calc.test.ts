import { describe, expect, it } from 'vitest'
import { calcEmployeeInsurance, calcProgressiveTax, computePayrollLine } from './payroll.calc'
import { MOCK_CONFIG } from './payroll.types'

describe('calcProgressiveTax — thuế TNCN lũy tiến từng phần', () => {
  it('tính đúng ví dụ 12 triệu', () => {
    // 5tr×5% + 5tr×10% + 2tr×15% = 250.000 + 500.000 + 300.000
    expect(calcProgressiveTax(12_000_000, MOCK_CONFIG.tax.brackets)).toBe(1_050_000)
  })

  it('thu nhập 0 hoặc âm thì thuế = 0', () => {
    expect(calcProgressiveTax(0, MOCK_CONFIG.tax.brackets)).toBe(0)
    expect(calcProgressiveTax(-5_000_000, MOCK_CONFIG.tax.brackets)).toBe(0)
  })

  it('bậc cao nhất 35% cho phần vượt 80 triệu', () => {
    // 80tr: 250k + 500k + 1.2tr + 2.8tr + 5tr + 8.4tr = 18.150.000
    // + 20tr×35% = 7.000.000 -> 25.150.000
    expect(calcProgressiveTax(100_000_000, MOCK_CONFIG.tax.brackets)).toBe(25_150_000)
  })
})

describe('calcEmployeeInsurance — trần đóng BH', () => {
  it('áp trần 20 × lương cơ sở', () => {
    const result = calcEmployeeInsurance(100_000_000, MOCK_CONFIG.insurance)
    const capped = 20 * 2_340_000
    expect(result.social).toBe(Math.round(capped * 0.08))
    expect(result.total).toBe(
      Math.round(capped * 0.08) + Math.round(capped * 0.015) + Math.round(capped * 0.01),
    )
  })
})

describe('computePayrollLine — gross -> net', () => {
  it('khớp tổng: gross - khấu trừ = net', () => {
    const line = computePayrollLine(
      {
        employeeId: 'emp-01',
        employeeCode: 'NV-001',
        employeeName: 'Nguyễn Văn An',
        departmentName: 'Công nghệ',
        period: '2026-11',
        baseSalary: 32_000_000,
        allowance: 2_000_000,
        overtimePay: 3_200_000,
        bonus: 2_000_000,
        dependents: 1,
        advances: 3_000_000,
      },
      MOCK_CONFIG,
    )

    expect(line.gross).toBe(39_200_000)
    expect(line.netPay).toBe(line.gross - line.totalDeductions)
    expect(line.totalDeductions).toBe(
      line.totalEmployeeInsurance + line.personalIncomeTax + line.advances + line.otherDeductions,
    )
    // BH đóng trên lương chính 32tr, không gồm OT/thưởng.
    expect(line.totalEmployeeInsurance).toBe(
      Math.round(32_000_000 * 0.08) + Math.round(32_000_000 * 0.015) + Math.round(32_000_000 * 0.01),
    )
    expect(line.employerCost).toBeGreaterThan(line.gross)
  })

  it('phụ cấp không chịu thuế vẫn vào gross nhưng không vào thu nhập tính thuế', () => {
    const withTaxable = computePayrollLine(
      {
        employeeId: 'x', employeeCode: 'X', employeeName: 'X', departmentName: 'X',
        period: '2026-11', baseSalary: 20_000_000, allowance: 0,
        nonTaxableAllowance: 1_000_000, overtimePay: 0, bonus: 0, dependents: 0,
      },
      MOCK_CONFIG,
    )
    const withoutTaxable = computePayrollLine(
      {
        employeeId: 'x', employeeCode: 'X', employeeName: 'X', departmentName: 'X',
        period: '2026-11', baseSalary: 20_000_000, allowance: 0,
        nonTaxableAllowance: 0, overtimePay: 0, bonus: 0, dependents: 0,
      },
      MOCK_CONFIG,
    )
    expect(withTaxable.gross - withoutTaxable.gross).toBe(1_000_000)
    expect(withTaxable.taxableIncome).toBe(withoutTaxable.taxableIncome)
  })
})
