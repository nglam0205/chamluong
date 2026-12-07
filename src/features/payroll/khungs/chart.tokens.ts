/**
 * Token màu cho MỌI biểu đồ trong app.
 *
 * Đây là lớp "viz token" - tách hẳn khỏi màu UI (indigo #4f46e5 trong theme.ts).
 * Lý do tách: màu UI cần tương phản với nút/chữ, màu biểu đồ cần tương phản với
 * nền chart VÀ phân biệt được với nhau kể cả khi người xem bị mù màu.
 *
 * Bộ màu này đã được kiểm định bằng script validate_palette (OKLab ΔE, CVD, contrast)
 * cho cả 2 chế độ sáng/tối trên chính nền chart của app:
 *   - light (surface #ffffff): ALL PASS — worst adjacent CVD ΔE 9.1
 *   - dark  (surface #171a23): ALL PASS — worst adjacent CVD ΔE 8.4
 *
 * QUY TẮC BẤT DI BẤT DỊCH:
 *  1. Gán màu theo THỨ TỰ CỐ ĐỊNH của mảng categorical. Không xoay vòng, không tự
 *     sinh màu thứ 9. Quá 8 chuỗi -> gộp phần đuôi vào "Khác".
 *  2. Màu đi theo THỰC THỂ, không theo thứ hạng. Ẩn/hiện 1 chuỗi không được làm
 *     các chuỗi còn lại đổi màu.
 *  3. Biểu đồ dạng scatter/bubble (mọi cặp đều cạnh nhau) chỉ dùng 3 slot đầu.
 *  4. Trong light mode, aqua/vàng/hồng có contrast < 3:1 trên nền trắng -> BẮT BUỘC
 *     có nhãn trực tiếp hoặc bảng dữ liệu đi kèm (không được chỉ dựa vào màu).
 */

export type ChartMode = 'light' | 'dark'

/** 8 slot phân loại (categorical). Dùng theo đúng thứ tự 0..7. */
const CATEGORICAL: Record<ChartMode, readonly string[]> = {
  light: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'],
  dark: ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c', '#9085e9', '#e66767'],
}

/** Màu cho 1 chuỗi dữ liệu đơn lẻ (biểu đồ 1 series). */
const SINGLE_HUE: Record<ChartMode, string> = {
  light: '#2a78d6',
  dark: '#3987e5',
}

/** Màu "mờ" cho phần bối cảnh khi muốn làm nổi 1 chuỗi (emphasis). */
const MUTED_MARK: Record<ChartMode, string> = {
  light: '#c3c2b7',
  dark: '#4a4a46',
}

/** Thang tuần tự (sequential) 1 sắc xanh, nhạt -> đậm. Dùng cho heatmap / magnitude. */
const SEQUENTIAL_BLUE: Record<ChartMode, readonly string[]> = {
  light: [
    '#cde2fb',
    '#b7d3f6',
    '#9ec5f4',
    '#86b6ef',
    '#6da7ec',
    '#5598e7',
    '#3987e5',
    '#2a78d6',
    '#256abf',
    '#1c5cab',
    '#184f95',
    '#104281',
    '#0d366b',
  ],
  dark: [
    '#cde2fb',
    '#b7d3f6',
    '#9ec5f4',
    '#86b6ef',
    '#6da7ec',
    '#5598e7',
    '#3987e5',
    '#2a78d6',
    '#256abf',
    '#1c5cab',
    '#184f95',
    '#104281',
  ],
}

/**
 * Màu TRẠNG THÁI - dành riêng cho good/warning/serious/critical.
 * TUYỆT ĐỐI không dùng cho "chuỗi số 4". Luôn đi kèm icon + nhãn chữ,
 * không bao giờ chỉ có màu (kể cả warning/serious có contrast thấp ở light mode).
 */
export const STATUS_COLORS = {
  good: '#0ca30c',
  warning: '#fab219',
  serious: '#ec835a',
  critical: '#d03b3b',
} as const

export type StatusTone = keyof typeof STATUS_COLORS

/** Màu chữ cho số liệu tăng/giảm: "up good" có màu khác theo chế độ. */
const DELTA_GOOD: Record<ChartMode, string> = { light: '#006300', dark: '#0ca30c' }
const DELTA_BAD: Record<ChartMode, string> = { light: '#d03b3b', dark: '#e66767' }

/** Token chrome của chart: lưới, trục, nền, mực chữ. */
export interface ChartChrome {
  surface: string
  gridline: string
  baseline: string
  textPrimary: string
  textSecondary: string
  textMuted: string
}

const CHROME: Record<ChartMode, ChartChrome> = {
  light: {
    surface: '#ffffff',
    gridline: '#e9edf5',
    baseline: '#c3c2b7',
    textPrimary: '#111827',
    textSecondary: '#475569',
    textMuted: '#898781',
  },
  dark: {
    surface: '#171a23',
    gridline: '#2a2f3e',
    baseline: '#3a4054',
    textPrimary: '#e7e9f0',
    textSecondary: '#a7aec0',
    textMuted: '#898781',
  },
}

/** Lấy màu chuỗi theo index. index >= 8 KHÔNG được phép -> gộp vào "Khác". */
export function categoricalColor(index: number, mode: ChartMode): string {
  const palette = CATEGORICAL[mode]
  if (index < 0) return palette[0]
  if (index >= palette.length) {
    // Cảnh báo sớm khi lập trình viên vô tình thêm chuỗi thứ 9.
    console.warn(`[chart] Vượt 8 slot màu — gộp phần đuôi vào "Khác". index=${index}`)
    return MUTED_MARK[mode]
  }
  return palette[index]
}

export function singleHue(mode: ChartMode): string {
  return SINGLE_HUE[mode]
}

export function mutedMark(mode: ChartMode): string {
  return MUTED_MARK[mode]
}

export function deltaColor(direction: 'up' | 'down', upIsGood: boolean, mode: ChartMode): string {
  const good = direction === 'up' ? upIsGood : !upIsGood
  return good ? DELTA_GOOD[mode] : DELTA_BAD[mode]
}

export function chartChrome(mode: ChartMode): ChartChrome {
  return CHROME[mode]
}

/** Nội suy bước thang tuần tự theo giá trị 0..1 (0 = nhạt nhất). */
export function sequentialStep(ratio: number, mode: ChartMode): string {
  const ramp = SEQUENTIAL_BLUE[mode]
  const clamped = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0))
  return ramp[Math.round(clamped * (ramp.length - 1))]
}
