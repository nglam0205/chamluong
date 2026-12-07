/**
 * UI primitives dùng chung — xây bằng Tailwind utility class, KHÔNG dùng thư viện UI nặng.
 * Mọi component ở đây đều: có aria-*, focus-visible ring, hỗ trợ dark mode qua token CSS.
 *
 * Token CSS (định nghĩa trong styles.css hoặc design-system.css):
 *   var(--surface), var(--border), var(--text), var(--text-2), var(--primary) ...
 */

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

// ─────────────────────────────────────────────────────────────────────────────
// Button
// ─────────────────────────────────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  icon?: ReactNode
}

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] shadow-sm disabled:bg-[var(--primary)]/50',
  secondary: 'bg-[var(--surface)] text-[var(--text)] border border-[var(--border-strong)] hover:bg-[var(--surface-soft)]',
  ghost: 'bg-transparent text-[var(--text-2)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]',
  danger: 'bg-[var(--danger)] text-white hover:brightness-90',
}

const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  className = '',
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center rounded-lg font-medium transition-colors
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2
        disabled:cursor-not-allowed disabled:opacity-60
        ${BUTTON_VARIANT[variant]} ${BUTTON_SIZE[size]} ${className}`}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Badge / StatusBadge
// ─────────────────────────────────────────────────────────────────────────────

type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

const BADGE_TONE: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--surface-soft)] text-[var(--text-2)] border-[var(--border)]',
  info: 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/20',
  success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  danger: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20',
}

/** Badge thường — cho tag/phòng ban. */
export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: BadgeTone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium
        ${BADGE_TONE[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

/**
 * StatusBadge — cho trạng thái Quản trị. LUÔN có icon + chữ, không dùng màu đơn lẻ
 * (quy tắc a11y: không truyền tải ý nghĩa chỉ bằng màu sắc).
 */
export function StatusBadge({
  tone,
  icon,
  label,
}: {
  tone: BadgeTone
  icon: ReactNode
  label: string
}) {
  return (
    <Badge tone={tone}>
      <span aria-hidden="true">{icon}</span>
      {label}
    </Badge>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Input với validation realtime
// ─────────────────────────────────────────────────────────────────────────────

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string | null
  hint?: string
  suffix?: string
}

export function Field({ label, error, hint, suffix, id, ...rest }: FieldProps) {
  const generatedId = id ?? `field-${label.toLowerCase().replace(/\s+/g, '-')}`
  const errorId = `${generatedId}-error`
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={generatedId} className="text-xs font-medium text-[var(--text-2)]">
        {label}
      </label>
      <div className="relative">
        <input
          {...rest}
          id={generatedId}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className={`h-10 w-full rounded-lg border bg-[var(--surface)] px-3 text-sm text-[var(--text)]
            placeholder:text-[var(--text-3)] transition-colors
            focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40
            ${error ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]'}
            ${suffix ? 'pr-12' : ''}`}
        />
        {suffix && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-3)]">
            {suffix}
          </span>
        )}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-[var(--danger)]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-[var(--text-3)]">{hint}</p>
      ) : null}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Empty / Error / Skeleton — BẮT BUỘC có ở mọi màn hình
// ─────────────────────────────────────────────────────────────────────────────

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center"
    >
      <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-soft)] text-2xl">
        📋
      </div>
      <p className="text-sm font-semibold text-[var(--text)]">{title}</p>
      <p className="max-w-sm text-sm text-[var(--text-2)]">{description}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="m-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm dark:border-red-900 dark:bg-red-950/30"
    >
      <span aria-hidden="true" className="text-lg">⚠️</span>
      <div className="flex-1">
        <p className="font-semibold text-red-800 dark:text-red-300">Không tải được dữ liệu</p>
        <p className="mt-1 text-red-700 dark:text-red-400">{message}</p>
      </div>
      {onRetry && <Button size="sm" onClick={onRetry}>Thử lại</Button>}
    </div>
  )
}

/** Skeleton hàng bảng — giữ nguyên chiều cao để không bị layout jump. */
export function TableSkeleton({ rows = 8, columns = 6 }: { rows?: number; columns?: number }) {
  return (
    <div role="status" aria-label="Đang tải dữ liệu" className="divide-y divide-[var(--border-soft)]">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex h-14 items-center gap-4 px-4">
          {Array.from({ length: columns }).map((__, colIndex) => (
            <div
              key={colIndex}
              className="h-3 animate-pulse rounded bg-[var(--surface-soft)]"
              style={{ width: colIndex === 1 ? '22%' : colIndex === 0 ? '6%' : '12%' }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Toast — interface tối giản, cắm vào AntApp.message hoặc thay bằng Sonner
// ─────────────────────────────────────────────────────────────────────────────

export interface ToastApi {
  success: (message: string) => void
  error: (message: string) => void
  warning?: (message: string) => void
}
