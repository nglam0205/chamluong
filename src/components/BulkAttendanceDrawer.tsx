import {
  CheckOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SaveOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App as AntApp,
  Button,
  Divider,
  Drawer,
  Empty,
  Grid,
  Input,
  Modal,
  Segmented,
  Space,
  Tag,
  Typography,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useApp } from '../context/AppContext'
import {
  datesInRange,
  filterWeekdays,
  planBulkLeave,
  previewBulkApply,
  shiftToBulkInput,
  validateBulkShifts,
  WEEKDAY_OPTIONS,
  type BulkConflictMode,
  type BulkEntry,
} from '../lib/bulk'
import { computeDay, computePeriod, shiftTypeMeta } from '../lib/calc'
import {
  formatDate,
  formatDuration,
  formatHours,
  formatMoney,
  weekday,
} from '../lib/format'
import { templateToShiftInput } from '../lib/templates'
import type { Shift, ShiftInput, ShiftTemplate } from '../types'
import CalendarPanel from './CalendarPanel'
import SmartDatePicker from './SmartDatePicker'
import SmartRangePicker, { type RangePreset } from './SmartRangePicker'
import SmartTimePicker from './SmartTimePicker'

const { Text } = Typography

type BulkMode = 'template' | 'copy' | 'leave'
type DateMode = 'range' | 'pick'

interface Props {
  open: boolean
  onClose: () => void
}

const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]
const WEEKDAYS_ONLY = [1, 2, 3, 4, 5]
const WEEKEND_ONLY = [0, 6]

function atTime(time: string): Dayjs {
  return dayjs(`2000-01-01 ${time}:00`)
}

function timeString(value: Dayjs | null, fallback: string): string {
  return value ? value.format('HH:mm') : fallback
}

function previewShifts(date: string, inputs: ShiftInput[]): Shift[] {
  return inputs.map((input, index) => ({
    id: `preview-${date}-${index}`,
    date,
    name: input.name,
    type: input.type,
    start: input.start,
    end: input.end,
    rateOverride: input.rateOverride ?? null,
    note: input.note ?? '',
    createdAt: 0,
    updatedAt: 0,
  }))
}

function customShift(): ShiftInput {
  return {
    date: '',
    name: 'Ca làm',
    type: 'custom',
    start: '08:00',
    end: '17:00',
    rateOverride: null,
    note: '',
  }
}

interface ShiftEditorProps {
  shifts: ShiftInput[]
  onChange: (next: ShiftInput[]) => void
  emptyText?: string
}

function ShiftEditor({ shifts, onChange, emptyText }: ShiftEditorProps) {
  const update = (index: number, patch: Partial<ShiftInput>) => {
    onChange(shifts.map((shift, i) => (i === index ? { ...shift, ...patch } : shift)))
  }
  const remove = (index: number) => onChange(shifts.filter((_, i) => i !== index))

  if (shifts.length === 0) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={emptyText ?? 'Chưa có ca làm'}
        className="bulk-empty"
      />
    )
  }

  return (
    <div className="bulk-shift-list">
      {shifts.map((shift, index) => {
        const meta = shiftTypeMeta(shift.type)
        const errors = validateBulkShifts([shift])
        return (
          <div className="bulk-shift-row" key={index}>
            <div className="bulk-shift-top">
              <Tag color={meta.color} bordered={false}>
                {meta.label}
              </Tag>
              <Input
                size="small"
                value={shift.name}
                maxLength={60}
                aria-label="Tên ca"
                onChange={(event) => update(index, { name: event.target.value })}
                className="bulk-shift-name"
              />
              <Button
                type="text"
                danger
                size="small"
                icon={<DeleteOutlined />}
                aria-label="Xóa ca"
                onClick={() => remove(index)}
              />
            </div>
            <div className="bulk-shift-times">
              <SmartTimePicker
                value={atTime(shift.start)}
                onChange={(value) => update(index, { start: timeString(value, shift.start) })}
              />
              <span className="bulk-time-sep">→</span>
              <SmartTimePicker
                value={atTime(shift.end)}
                onChange={(value) => update(index, { end: timeString(value, shift.end) })}
              />
            </div>
            {errors.length > 0 && <div className="bulk-row-error">{errors[0]}</div>}
          </div>
        )
      })}
    </div>
  )
}

export default function BulkAttendanceDrawer({ open, onClose }: Props) {
  const {
    shifts,
    templates,
    settings,
    applyBulkShifts,
    undoBulkShifts,
    applyBulkLeave,
    undoBulkLeave,
  } = useApp()
  const { message, notification } = AntApp.useApp()
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.lg

  const [mode, setMode] = useState<BulkMode>('template')
  const [dateMode, setDateMode] = useState<DateMode>('range')
  const [range, setRange] = useState<[Dayjs, Dayjs]>([
    dayjs().startOf('month'),
    dayjs().endOf('month'),
  ])
  const [pickedDates, setPickedDates] = useState<Set<string>>(new Set())
  const [viewMonth, setViewMonth] = useState<Dayjs>(dayjs())
  const [weekdays, setWeekdays] = useState<number[]>(ALL_WEEKDAYS)
  const [baseShifts, setBaseShifts] = useState<ShiftInput[]>([])
  const [copySource, setCopySource] = useState<Dayjs>(dayjs())
  const [conflictMode, setConflictMode] = useState<BulkConflictMode>('skip')
  const [overrides, setOverrides] = useState<Record<string, ShiftInput[]>>({})
  const [removedDates, setRemovedDates] = useState<Set<string>>(new Set())
  const [editDate, setEditDate] = useState<string | null>(null)
  const [editShifts, setEditShifts] = useState<ShiftInput[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setMode('template')
    setDateMode('range')
    setRange([dayjs().startOf('month'), dayjs().endOf('month')])
    setPickedDates(new Set())
    setViewMonth(dayjs())
    setWeekdays(ALL_WEEKDAYS)
    setConflictMode('skip')
    setOverrides({})
    setRemovedDates(new Set())
    setCopySource(dayjs())
    setBaseShifts(templates.length > 0 ? [templateToShiftInput(templates[0], '')] : [])
    setEditDate(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const copySourceKey = copySource.format('YYYY-MM-DD')

  useEffect(() => {
    if (!open || mode !== 'copy') return
    const source = shifts
      .filter((shift) => shift.date === copySourceKey)
      .sort((a, b) => a.start.localeCompare(b.start))
    setBaseShifts(source.map((shift) => shiftToBulkInput(shift, '')))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, copySourceKey])

  const rangePresets: RangePreset[] = useMemo(
    () => [
      { label: 'Tuần này', value: [dayjs().startOf('week'), dayjs().endOf('week')] },
      { label: 'Tháng này', value: [dayjs().startOf('month'), dayjs().endOf('month')] },
      {
        label: 'Tháng sau',
        value: [
          dayjs().add(1, 'month').startOf('month'),
          dayjs().add(1, 'month').endOf('month'),
        ],
      },
      { label: '7 ngày tới', value: [dayjs(), dayjs().add(6, 'day')] },
    ],
    [],
  )

  const dateResult = useMemo(() => {
    try {
      const base =
        dateMode === 'range'
          ? datesInRange(range[0].format('YYYY-MM-DD'), range[1].format('YYYY-MM-DD'))
          : [...pickedDates].sort()
      return { dates: filterWeekdays(base, weekdays), error: null as string | null }
    } catch (error) {
      return {
        dates: [] as string[],
        error: error instanceof Error ? error.message : 'Khoảng ngày không hợp lệ',
      }
    }
  }, [dateMode, range, pickedDates, weekdays])

  const targetDates = dateResult.dates

  const entries = useMemo<BulkEntry[]>(() => {
    if (mode === 'leave') return []
    return targetDates
      .filter((date) => !removedDates.has(date))
      .map((date) => {
        const source = overrides[date] ?? baseShifts
        return { date, shifts: source.map((shift) => ({ ...shift, date })) }
      })
  }, [mode, targetDates, removedDates, overrides, baseShifts])

  const errorMap = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const entry of entries) {
      const errors = validateBulkShifts(entry.shifts)
      if (errors.length > 0) map.set(entry.date, errors)
    }
    return map
  }, [entries])

  const validEntries = useMemo(
    () => entries.filter((entry) => !errorMap.has(entry.date)),
    [entries, errorMap],
  )

  const preview = useMemo(
    () => previewBulkApply(validEntries, shifts, settings, conflictMode),
    [validEntries, shifts, settings, conflictMode],
  )

  const addedEntries = useMemo(
    () => validEntries.filter((entry) => !preview.skippedDates.includes(entry.date)),
    [validEntries, preview.skippedDates],
  )

  const addedSummary = useMemo(
    () =>
      computePeriod(
        addedEntries.flatMap((entry) => previewShifts(entry.date, entry.shifts)),
        settings,
      ),
    [addedEntries, settings],
  )

  const leavePlan = useMemo(
    () => planBulkLeave(targetDates.filter((date) => !removedDates.has(date)), shifts),
    [targetDates, removedDates, shifts],
  )

  const leaveSummary = useMemo(
    () => computePeriod(leavePlan.deletions, settings),
    [leavePlan.deletions, settings],
  )

  const toggleWeekday = (value: number) => {
    setWeekdays((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value].sort(),
    )
  }

  const togglePickedDate = (value: Dayjs) => {
    const key = value.format('YYYY-MM-DD')
    setPickedDates((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const selectMonthInPicker = () => {
    const start = viewMonth.startOf('month')
    const days = start.daysInMonth()
    setPickedDates((prev) => {
      const next = new Set(prev)
      for (let i = 0; i < days; i += 1) next.add(start.add(i, 'day').format('YYYY-MM-DD'))
      return next
    })
  }

  const appendTemplate = (template: ShiftTemplate) => {
    setBaseShifts((prev) => {
      if (prev.some((shift) => shift.start === template.start && shift.end === template.end)) {
        return prev
      }
      if (prev.length >= 10) return prev
      return [...prev, templateToShiftInput(template, '')]
    })
  }

  const openDayEditor = (entry: BulkEntry) => {
    setEditShifts(entry.shifts.map((shift) => ({ ...shift })))
    setEditDate(entry.date)
  }

  const removeDay = (date: string) => {
    setRemovedDates((prev) => new Set(prev).add(date))
    setOverrides((prev) => {
      if (!(date in prev)) return prev
      const next = { ...prev }
      delete next[date]
      return next
    })
  }

  const restoreAll = () => {
    setRemovedDates(new Set())
    setOverrides({})
  }

  const applyDayEditor = () => {
    if (!editDate) return
    if (editShifts.length === 0) {
      removeDay(editDate)
    } else {
      setOverrides((prev) => ({ ...prev, [editDate]: editShifts }))
      setRemovedDates((prev) => {
        if (!prev.has(editDate)) return prev
        const next = new Set(prev)
        next.delete(editDate)
        return next
      })
    }
    setEditDate(null)
  }

  const notifyResult = (title: string, description: ReactNode, onUndo: () => void) => {
    const key = `bulk-${Date.now()}`
    notification.success({
      key,
      message: title,
      description,
      duration: 9,
      placement: 'bottomRight',
      btn: (
        <Button
          size="small"
          icon={<ClockCircleOutlined />}
          onClick={() => {
            notification.destroy(key)
            onUndo()
          }}
        >
          Hoàn tác
        </Button>
      ),
    })
  }

  const handleApply = async () => {
    if (saving) return
    if (mode === 'leave') {
      if (leavePlan.dates.length === 0) {
        message.error('Chưa chọn ngày nào để đánh dấu nghỉ')
        return
      }
      setSaving(true)
      try {
        const result = await applyBulkLeave(leavePlan.dates)
        if (result.removed.length === 0) {
          message.info('Những ngày đã chọn không có ca nào để xóa')
          return
        }
        notifyResult(
          `Đã đánh dấu nghỉ ${result.affectedDates.length} ngày`,
          `${result.removed.length} ca đã được xóa khỏi lịch.`,
          () => void undoBulkLeave(result),
        )
        onClose()
      } catch (error) {
        message.error(error instanceof Error ? error.message : 'Không đánh dấu được ngày nghỉ')
      } finally {
        setSaving(false)
      }
      return
    }

    if (validEntries.length === 0) {
      message.error('Chưa có ngày hoặc ca hợp lệ để lưu')
      return
    }

    setSaving(true)
    try {
      const result = await applyBulkShifts(validEntries, conflictMode)
      const successDays = validEntries.length - result.skippedDates.length
      const parts = [`${successDays} ngày · ${result.added.length} ca`]
      if (result.overwrittenDates.length > 0) {
        parts.push(`ghi đè ${result.overwrittenDates.length} ngày`)
      }
      if (result.skippedDates.length > 0) {
        parts.push(`bỏ qua ${result.skippedDates.length} ngày (${result.skippedShiftCount} ca)`)
      }
      if (result.duplicateShiftCount > 0) {
        parts.push(`bỏ ${result.duplicateShiftCount} ca trùng giờ`)
      }
      if (errorMap.size > 0) parts.push(`${errorMap.size} ngày lỗi chưa lưu`)

      notifyResult('Đã chấm công hàng loạt', parts.join(' · '), () => void undoBulkShifts(result))
      if (errorMap.size > 0) {
        message.warning(`${errorMap.size} ngày có dữ liệu không hợp lệ nên chưa được lưu`)
      }
      onClose()
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không lưu được dữ liệu')
    } finally {
      setSaving(false)
    }
  }

  const modeOptions = [
    { label: 'Theo ca mẫu', value: 'template' },
    { label: 'Sao chép ngày', value: 'copy' },
    { label: 'Đánh dấu nghỉ', value: 'leave' },
  ]

  const conflictOptions = [
    { label: 'Bỏ qua ngày đã có', value: 'skip' },
    { label: 'Thêm tiếp', value: 'append' },
    { label: 'Ghi đè', value: 'overwrite' },
  ]

  const summaryDays = mode === 'leave' ? leavePlan.affectedDates.length : addedEntries.length
  const summaryShifts = mode === 'leave' ? leavePlan.deletions.length : addedSummary.shiftCount
  const summaryMinutes =
    mode === 'leave' ? leaveSummary.workedMinutes : addedSummary.workedMinutes
  const summaryWage = mode === 'leave' ? leaveSummary.totalWage : addedSummary.totalWage
  const canApply =
    mode === 'leave' ? leavePlan.dates.length > 0 : validEntries.length > 0

  const activeBaseCount = entries.length

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        width={isMobile ? '100%' : 640}
        className="bulk-drawer"
        title={
          <Space>
            <ThunderboltOutlined />
            <span>Chấm công hàng loạt</span>
          </Space>
        }
        styles={{ body: { padding: isMobile ? 12 : 16 } }}
        footer={
          <div className="bulk-footer">
            <div className="bulk-footer-stats">
              <strong>{summaryDays}</strong> ngày · <strong>{summaryShifts}</strong> ca ·{' '}
              {formatHours(summaryMinutes)} ·{' '}
              <span className="bulk-footer-wage">
                {formatMoney(summaryWage, settings.currency)}
              </span>
            </div>
            <Space>
              <Button onClick={onClose}>Hủy</Button>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                loading={saving}
                disabled={!canApply}
                onClick={() => void handleApply()}
              >
                {mode === 'leave' ? 'Đánh dấu nghỉ' : `Lưu ${summaryShifts} ca`}
              </Button>
            </Space>
          </div>
        }
      >
        <Segmented
          block
          value={mode}
          onChange={(value) => setMode(value as BulkMode)}
          options={modeOptions}
          className="bulk-mode"
        />

        <div className="bulk-section">
          <div className="bulk-section-head">
            <Text strong>1. Chọn ngày</Text>
            <Text type="secondary">{targetDates.length} ngày</Text>
          </div>

          <Segmented
            block
            size="small"
            value={dateMode}
            onChange={(value) => setDateMode(value as DateMode)}
            options={[
              { label: 'Khoảng ngày', value: 'range' },
              { label: 'Chọn nhiều ngày', value: 'pick' },
            ]}
          />

          {dateMode === 'range' ? (
            <div className="bulk-range">
              <SmartRangePicker
                value={range}
                onChange={setRange}
                presets={rangePresets}
              />
            </div>
          ) : (
            <div className="bulk-pick">
              <div className="bulk-pick-actions">
                <Button size="small" icon={<CheckOutlined />} onClick={selectMonthInPicker}>
                  Chọn cả tháng
                </Button>
                <Button size="small" onClick={() => setPickedDates(new Set())}>
                  Bỏ chọn
                </Button>
                <Text type="secondary">{pickedDates.size} ngày đã chọn</Text>
              </div>
              <CalendarPanel
                viewMonth={viewMonth}
                onViewMonthChange={setViewMonth}
                selectedDates={pickedDates}
                onToggleDay={togglePickedDate}
              />
            </div>
          )}

          {dateResult.error && <Alert type="warning" showIcon message={dateResult.error} />}

          <div className="bulk-weekdays">
            <Text type="secondary" className="bulk-weekdays-label">
              Lặp theo thứ
            </Text>
            <div className="bulk-weekday-grid">
              {WEEKDAY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`bulk-weekday${weekdays.includes(option.value) ? ' is-active' : ''}`}
                  aria-pressed={weekdays.includes(option.value)}
                  onClick={() => toggleWeekday(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="bulk-weekday-presets">
              <Button size="small" onClick={() => setWeekdays(ALL_WEEKDAYS)}>
                Tất cả
              </Button>
              <Button size="small" onClick={() => setWeekdays(WEEKDAYS_ONLY)}>
                T2–T6
              </Button>
              <Button size="small" onClick={() => setWeekdays(WEEKEND_ONLY)}>
                Cuối tuần
              </Button>
            </div>
          </div>
        </div>

        {mode !== 'leave' && (
          <div className="bulk-section">
            <div className="bulk-section-head">
              <Text strong>
                {mode === 'copy' ? '2. Ca làm sao chép' : '2. Ca làm áp dụng'}
              </Text>
              <Text type="secondary">{activeBaseCount} ngày sẽ áp dụng</Text>
            </div>

            {mode === 'copy' && (
              <div className="bulk-copy-source">
                <Text type="secondary">Chép ca từ ngày</Text>
                <SmartDatePicker
                  value={copySource}
                  onChange={(value) => {
                    if (value) setCopySource(value)
                  }}
                />
                {baseShifts.length === 0 && (
                  <Alert
                    type="info"
                    showIcon
                    message="Ngày nguồn chưa có ca làm nào để sao chép."
                  />
                )}
              </div>
            )}

            {mode === 'template' && templates.length > 0 && (
              <div className="bulk-template-quick">
                <Text type="secondary" className="bulk-template-label">
                  Thêm nhanh từ mẫu
                </Text>
                <div className="bulk-template-grid">
                  {templates.map((template) => {
                    const meta = shiftTypeMeta(template.type)
                    return (
                      <Button
                        key={template.id}
                        size="small"
                        className="bulk-template-btn"
                        onClick={() => appendTemplate(template)}
                      >
                        <span>{template.name}</span>
                        <small style={{ color: meta.color }}>
                          {template.start}–{template.end}
                        </small>
                      </Button>
                    )
                  })}
                </div>
              </div>
            )}

            <ShiftEditor
              shifts={baseShifts}
              onChange={setBaseShifts}
              emptyText="Thêm ca mẫu hoặc ca tự tạo để áp dụng"
            />

            <div className="bulk-shift-actions">
              <Button
                size="small"
                icon={<PlusOutlined />}
                onClick={() => setBaseShifts((prev) => [...prev, customShift()])}
                disabled={baseShifts.length >= 10}
              >
                Thêm ca tự tạo
              </Button>
              <Text type="secondary">Tối đa 10 ca / ngày</Text>
            </div>

            <Divider style={{ margin: '14px 0' }} />

            <div className="bulk-section-head">
              <Text strong>Xử lý ngày đã có dữ liệu</Text>
            </div>
            <Segmented
              block
              value={conflictMode}
              onChange={(value) => setConflictMode(value as BulkConflictMode)}
              options={conflictOptions}
            />
            <Text type="secondary" className="bulk-hint">
              {conflictMode === 'skip'
                ? 'Ngày đã có ca sẽ được giữ nguyên, không thêm ca mới.'
                : conflictMode === 'append'
                  ? 'Thêm ca mới vào ngày đã có, tự bỏ các ca trùng giờ.'
                  : 'Xóa toàn bộ ca cũ của ngày bị trùng rồi thay bằng ca mới.'}
            </Text>
          </div>
        )}

        <div className="bulk-section">
          <div className="bulk-section-head">
            <Text strong>{mode === 'leave' ? '2. Ngày nghỉ' : '3. Xem trước'}</Text>
            {removedDates.size > 0 && (
              <Button size="small" type="link" onClick={restoreAll}>
                Khôi phục {removedDates.size} ngày đã bỏ
              </Button>
            )}
          </div>

          <div className="bulk-stats">
            <div className="bulk-stat">
              <span>{mode === 'leave' ? 'Ngày nghỉ' : 'Ngày áp dụng'}</span>
              <strong>{summaryDays}</strong>
            </div>
            <div className="bulk-stat">
              <span>{mode === 'leave' ? 'Ca sẽ xóa' : 'Ca sẽ thêm'}</span>
              <strong>{summaryShifts}</strong>
            </div>
            <div className="bulk-stat">
              <span>Tổng giờ</span>
              <strong>{formatHours(summaryMinutes)}</strong>
            </div>
            <div className="bulk-stat is-wage">
              <span>{mode === 'leave' ? 'Lương giảm' : 'Lương dự kiến'}</span>
              <strong>{formatMoney(summaryWage, settings.currency)}</strong>
            </div>
          </div>

          {errorMap.size > 0 && (
            <Alert
              type="warning"
              showIcon
              message={`${errorMap.size} ngày có dữ liệu không hợp lệ và sẽ không được lưu`}
              description={
                <ul className="bulk-error-list">
                  {[...errorMap.entries()].slice(0, 4).map(([date, errors]) => (
                    <li key={date}>
                      {weekday(date)}, {formatDate(date)}: {errors[0]}
                    </li>
                  ))}
                </ul>
              }
            />
          )}

          {mode === 'leave' ? (
            leavePlan.dates.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chọn ngày để đánh dấu nghỉ"
              />
            ) : (
              <div className="bulk-preview">
                {leavePlan.dates.map((date) => {
                  const removing = leavePlan.affectedDates.includes(date)
                  const count = shifts.filter((shift) => shift.date === date).length
                  const removed = removedDates.has(date)
                  return (
                    <div className={`bulk-preview-row${removed ? ' is-removed' : ''}`} key={date}>
                      <div className="bulk-preview-head">
                        <div>
                          <span className="bulk-preview-date">
                            {weekday(date)}, {formatDate(date)}
                          </span>
                          <div className="bulk-preview-tags">
                            {removed ? (
                              <Tag bordered={false}>Đã bỏ</Tag>
                            ) : removing ? (
                              <Tag color="red" bordered={false}>
                                Xóa {count} ca
                              </Tag>
                            ) : (
                              <Tag bordered={false}>Không có ca</Tag>
                            )}
                          </div>
                        </div>
                        <Space size={0}>
                          {removed ? (
                            <Button
                              size="small"
                              type="link"
                              onClick={() =>
                                setRemovedDates((prev) => {
                                  const next = new Set(prev)
                                  next.delete(date)
                                  return next
                                })
                              }
                            >
                              Hoàn tác
                            </Button>
                          ) : (
                            <Button
                              size="small"
                              type="text"
                              danger
                              icon={<DeleteOutlined />}
                              aria-label="Bỏ ngày"
                              onClick={() => removeDay(date)}
                            />
                          )}
                        </Space>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          ) : entries.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Chưa có ngày hoặc ca nào để áp dụng"
            />
          ) : (
            <div className="bulk-preview">
              {entries.map((entry) => {
                const day = computeDay(
                  entry.date,
                  previewShifts(entry.date, entry.shifts),
                  settings,
                )
                const errors = errorMap.get(entry.date)
                const isSkipped = preview.skippedDates.includes(entry.date)
                const isOverwrite = preview.overwrittenDates.includes(entry.date)
                const hasExisting = preview.conflictDates.includes(entry.date)
                const hasDuplicate = preview.duplicateDates.includes(entry.date)
                return (
                  <div
                    className={`bulk-preview-row${errors ? ' has-error' : ''}${isSkipped ? ' is-skipped' : ''}`}
                    key={entry.date}
                  >
                    <div className="bulk-preview-head">
                      <div className="bulk-preview-title">
                        <span className="bulk-preview-date">
                          {weekday(entry.date)}, {formatDate(entry.date)}
                        </span>
                        <div className="bulk-preview-tags">
                          {isSkipped && <Tag bordered={false}>Bỏ qua</Tag>}
                          {isOverwrite && (
                            <Tag color="orange" bordered={false}>
                              Ghi đè
                            </Tag>
                          )}
                          {hasExisting && !isSkipped && !isOverwrite && (
                            <Tag color="blue" bordered={false}>
                              Đã có ca
                            </Tag>
                          )}
                          {hasDuplicate && (
                            <Tag color="gold" bordered={false}>
                              Bỏ ca trùng
                            </Tag>
                          )}
                          {errors && (
                            <Tag color="red" bordered={false}>
                              Lỗi dữ liệu
                            </Tag>
                          )}
                        </div>
                      </div>
                      <Space size={0}>
                        <Button
                          size="small"
                          type="text"
                          icon={<EditOutlined />}
                          aria-label="Sửa ngày"
                          onClick={() => openDayEditor(entry)}
                        />
                        <Button
                          size="small"
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          aria-label="Bỏ ngày"
                          onClick={() => removeDay(entry.date)}
                        />
                      </Space>
                    </div>

                    <div className="bulk-preview-shifts">
                      {entry.shifts.map((shift, index) => {
                        const meta = shiftTypeMeta(shift.type)
                        return (
                          <span
                            key={index}
                            className="bulk-chip"
                            style={{ color: meta.color, background: `${meta.color}18` }}
                          >
                            {shift.start}–{shift.end}
                            <em>{shift.name}</em>
                          </span>
                        )
                      })}
                    </div>

                    <div className="bulk-preview-meta">
                      <span>
                        {entry.shifts.length} ca · {formatDuration(day.workedMinutes)}
                      </span>
                      <strong>{formatMoney(day.totalWage, settings.currency)}</strong>
                    </div>
                    {errors && <div className="bulk-row-error">{errors[0]}</div>}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </Drawer>

      <Modal
        open={editDate !== null}
        title={
          editDate ? `Sửa ca · ${weekday(editDate)}, ${formatDate(editDate)}` : 'Sửa ca'
        }
        onCancel={() => setEditDate(null)}
        onOk={applyDayEditor}
        okText="Áp dụng"
        cancelText="Hủy"
        width={isMobile ? '100%' : 520}
        destroyOnHidden
      >
        <ShiftEditor shifts={editShifts} onChange={setEditShifts} />
        <Button
          size="small"
          icon={<PlusOutlined />}
          style={{ marginTop: 10 }}
          disabled={editShifts.length >= 10}
          onClick={() => setEditShifts((prev) => [...prev, customShift()])}
        >
          Thêm ca
        </Button>
      </Modal>
    </>
  )
}