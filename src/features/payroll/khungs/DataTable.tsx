/**
 * DataTable — bảng dữ liệu lớn dùng chung.
 *
 * Đáp ứng yêu cầu: sticky header, sort, filter (ngoài bảng), search (ngoài bảng),
 * phân trang, chọn nhiều dòng, bulk action, loading skeleton, empty & error state.
 *
 * Vì sao tự viết thay vì dùng TanStack Table: bảng lương chỉ ~200 dòng/kỳ và
 * cần kiểm soát chặt cách hiển thị số tiền + sticky cột tên. Tự viết giữ bundle nhẹ
 * và không kéo thêm dependency. Khi cần grouping/virtualization (multi-company lớn)
 * thì thay bằng @tanstack/react-table — phần props giữ nguyên.
 */

import type { ReactNode } from 'react'
import { EmptyState, ErrorState, TableSkeleton } from './ui.primitives'

export type SortDir = 'asc' | 'desc'

export interface Column<T> {
  key: string
  header: string
  align?: 'left' | 'right' | 'center'
  width?: string
  sortable?: boolean
  /** Cột dính bên trái (tên nhân viên) — hữu ích khi bảng cuộn ngang. */
  stickyLeft?: boolean
  render: (row: T) => ReactNode
}

export interface DataTableProps<T> {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: ReactNode

  // Chọn nhiều dòng
  selectable?: boolean
  selectedKeys?: string[]
  onSelectedChange?: (keys: string[]) => void

  // Sort
  sort?: { key: string; dir: SortDir } | null
  onSortChange?: (next: { key: string; dir: SortDir }) => void

  // Phân trang
  page?: number
  pageSize?: number
  total?: number
  onPageChange?: (page: number) => void

  /** Thanh bulk action hiện khi có dòng được chọn. */
  bulkActions?: (selectedCount: number) => ReactNode
  /** Dòng tổng ở footer bảng. */
  footer?: ReactNode
}

const ALIGN: Record<'left' | 'right' | 'center', string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription = 'Dữ liệu sẽ xuất hiện ở đây khi có bản ghi.',
  emptyAction,
  selectable = false,
  selectedKeys = [],
  onSelectedChange,
  sort = null,
  onSortChange,
  page = 1,
  pageSize = 20,
  total = rows.length,
  onPageChange,
  bulkActions,
  footer,
}: DataTableProps<T>) {
  const allSelected = rows.length > 0 && rows.every((row) => selectedKeys.includes(rowKey(row)))
  const someSelected = rows.some((row) => selectedKeys.includes(rowKey(row)))

  const toggleAll = () => {
    if (!onSelectedChange) return
    if (allSelected) {
      const visible = new Set(rows.map(rowKey))
      onSelectedChange(selectedKeys.filter((key) => !visible.has(key)))
    } else {
      onSelectedChange([...new Set([...selectedKeys, ...rows.map(rowKey)])])
    }
  }

  const toggleOne = (key: string) => {
    if (!onSelectedChange) return
    onSelectedChange(
      selectedKeys.includes(key) ? selectedKeys.filter((k) => k !== key) : [...selectedKeys, key],
    )
  }

  const handleSort = (column: Column<T>) => {
    if (!column.sortable || !onSortChange) return
    const nextDir: SortDir = sort?.key === column.key && sort.dir === 'asc' ? 'desc' : 'asc'
    onSortChange({ key: column.key, dir: nextDir })
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1
  const rangeEnd = Math.min(page * pageSize, total)

  if (error) return <ErrorState message={error} onRetry={onRetry} />

  return (
    <div className="flex flex-col">
      {/* Bulk action bar — chỉ hiện khi có chọn dòng */}
      {selectable && selectedKeys.length > 0 && bulkActions && (
        <div
          role="region"
          aria-label="Thao tác hàng loạt"
          className="flex flex-wrap items-center gap-3 border-b border-[var(--border)] bg-[var(--primary-soft)] px-4 py-2.5 text-sm"
        >
          <span className="font-medium text-[var(--primary)]">
            Đã chọn {selectedKeys.length} dòng
          </span>
          <div className="flex flex-wrap items-center gap-2">{bulkActions(selectedKeys.length)}</div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[var(--surface-soft)]">
              {selectable && (
                <th scope="col" className="w-10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả dòng"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someSelected && !allSelected
                    }}
                    onChange={toggleAll}
                    className="h-4 w-4 cursor-pointer accent-[var(--primary)]"
                  />
                </th>
              )}
              {columns.map((column) => {
                const active = sort?.key === column.key
                const ariaSort = !column.sortable
                  ? undefined
                  : active
                    ? sort?.dir === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={ariaSort}
                    style={column.width ? { width: column.width } : undefined}
                    className={`whitespace-nowrap border-b border-[var(--border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-2)]
                      ${ALIGN[column.align ?? 'left']}
                      ${column.stickyLeft ? 'sticky left-0 z-20 bg-[var(--surface-soft)]' : ''}`}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(column)}
                        className="inline-flex items-center gap-1 rounded hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                      >
                        {column.header}
                        <span aria-hidden="true" className={active ? 'text-[var(--primary)]' : 'opacity-40'}>
                          {active && sort?.dir === 'desc' ? '↓' : '↑'}
                        </span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--border-soft)]">
            {loading && (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)} className="p-0">
                  <TableSkeleton rows={6} columns={columns.length} />
                </td>
              </tr>
            )}

            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)}>
                  <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
                </td>
              </tr>
            )}

            {!loading &&
              rows.map((row) => {
                const key = rowKey(row)
                const isSelected = selectedKeys.includes(key)
                return (
                  <tr
                    key={key}
                    aria-selected={selectable ? isSelected : undefined}
                    className={`transition-colors hover:bg-[var(--surface-soft)]
                      ${isSelected ? 'bg-[var(--primary-soft)]/60' : ''}`}
                  >
                    {selectable && (
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Chọn dòng ${key}`}
                          checked={isSelected}
                          onChange={() => toggleOne(key)}
                          className="h-4 w-4 cursor-pointer accent-[var(--primary)]"
                        />
                      </td>
                    )}
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={`whitespace-nowrap px-3 py-3 text-[var(--text)]
                          ${ALIGN[column.align ?? 'left']}
                          ${column.stickyLeft ? 'sticky left-0 z-10 bg-[var(--surface)] font-medium' : ''}`}
                      >
                        {column.render(row)}
                      </td>
                    ))}
                  </tr>
                )
              })}
          </tbody>

          {footer && (
            <tfoot>
              <tr className="border-t-2 border-[var(--border-strong)] bg-[var(--surface-soft)] font-semibold">
                {footer}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Phân trang */}
      {onPageChange && (
        <nav
          aria-label="Phân trang"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--text-2)]"
        >
          <span>
            Hiển thị {rangeStart}–{rangeEnd} / {total} dòng
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(1, page - 1))}
              disabled={page <= 1}
              aria-label="Trang trước"
              className="h-8 rounded-md border border-[var(--border)] px-2.5 disabled:opacity-40"
            >
              Trước
            </button>
            <span className="px-2 tabular-nums">
              Trang {page} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              aria-label="Trang sau"
              className="h-8 rounded-md border border-[var(--border)] px-2.5 disabled:opacity-40"
            >
              Sau
            </button>
          </div>
        </nav>
      )}
    </div>
  )
}
