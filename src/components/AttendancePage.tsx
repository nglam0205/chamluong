import {
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SunOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import {
  App as AntApp,
  Button,
  Calendar,
  Card,
  Divider,
  Drawer,
  Empty,
  Grid,
  List,
  Space,
  Tag,
  Typography,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import {
  computePeriod,
  groupShiftsByDate,
  shiftTypeMeta,
  timeToMinutes,
} from '../lib/calc'
import {
  formatDate,
  formatDuration,
  formatHours,
  formatMoney,
  dateToMonthKey,
  isDateInMonth,
  monthLabel,
  todayKey,
  weekday,
} from '../lib/format'
import { templateToShiftInput } from '../lib/templates'
import type { ShiftTemplate } from '../types'
import BulkAttendanceDrawer from './BulkAttendanceDrawer'

const { Text, Title } = Typography

export default function AttendancePage() {
  const {
    shifts,
    templates,
    settings,
    month,
    setMonth,
    openShiftDrawer,
    addShift,
    deleteShift,
  } = useApp()
  const { modal, message } = AntApp.useApp()
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.lg

  const monthShifts = useMemo(
    () => shifts.filter((shift) => shift.date.startsWith(month)),
    [shifts, month],
  )
  const summary = useMemo(() => computePeriod(monthShifts, settings), [monthShifts, settings])
  const shiftsByDate = useMemo(() => groupShiftsByDate(monthShifts), [monthShifts])
  const daysByDate = useMemo(
    () => new Map(summary.days.map((day) => [day.date, day])),
    [summary.days],
  )

  const [calendarValue, setCalendarValue] = useState<Dayjs>(dayjs(`${month}-01`))
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [dayOpen, setDayOpen] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)

  useEffect(() => {
    setCalendarValue((current) =>
      current.format('YYYY-MM') === month ? current : dayjs(`${month}-01`),
    )
  }, [month])

  useEffect(() => {
    if (selectedDate && !isDateInMonth(month, selectedDate)) {
      setSelectedDate(null)
      setDayOpen(false)
    }
  }, [month, selectedDate])

  const selectedDay = selectedDate ? daysByDate.get(selectedDate) : undefined
  const selectedShifts = selectedDate ? shiftsByDate.get(selectedDate) ?? [] : []

  const selectDate = useCallback(
    (date: string) => {
      setMonth(dateToMonthKey(date))
      setCalendarValue(dayjs(date))
      setSelectedDate(date)
      setDayOpen(true)
    },
    [setMonth],
  )

  const openDay = useCallback((date: string) => {
    setSelectedDate(date)
    setDayOpen(true)
  }, [])

  const handleQuickAdd = async (template: ShiftTemplate) => {
    if (!selectedDate) return
    try {
      await addShift(templateToShiftInput(template, selectedDate))
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không thêm được ca')
    }
  }

  const handleDelete = (id: string, label: string) => {
    modal.confirm({
      title: 'Xóa ca làm?',
      content: label,
      okText: 'Xóa',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: () => deleteShift(id),
    })
  }

  const goToday = () => {
    selectDate(todayKey())
  }

  const renderCell = useCallback((current: Dayjs) => {
    const key = current.format('YYYY-MM-DD')
    const list = shiftsByDate.get(key) ?? []
    const day = daysByDate.get(key)
    if (list.length === 0) return <div className="cal-cell cal-cell-empty" />

    return (
      <div
        className="cal-cell"
        onClick={(event) => {
          event.stopPropagation()
          openDay(key)
        }}
      >
        {list.slice(0, 2).map((shift) => {
          const meta = shiftTypeMeta(shift.type)
          return (
            <div
              key={shift.id}
              className="cal-chip"
              style={{ background: `${meta.color}14`, color: meta.color }}
            >
              <span className="cal-chip-time">
                {shift.start}–{shift.end}
              </span>
              <span className="cal-chip-name">{shift.name}</span>
            </div>
          )
        })}
        {list.length > 2 && <span className="cal-more">+{list.length - 2} ca</span>}
        {day && (
          <div className="cal-total">
            <span>{formatDuration(day.workedMinutes)}</span>
            <span>{formatMoney(day.totalWage, settings.currency)}</span>
          </div>
        )}
      </div>
    )
  }, [daysByDate, openDay, settings.currency, shiftsByDate])

  return (
    <div className="page attendance-page">
      <div className="page-heading">
        <div>
          <Title level={3} className="page-title">
            Chấm công {monthLabel(month)}
          </Title>
          <Text type="secondary">
            {summary.workdays} ngày công · {formatHours(summary.workedMinutes)} ·{' '}
            {formatMoney(summary.totalWage, settings.currency)}
          </Text>
        </div>
        <Space wrap>
          <Button onClick={goToday}>Hôm nay</Button>
          <Button icon={<ThunderboltOutlined />} onClick={() => setBulkOpen(true)}>
            Chấm công hàng loạt
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => openShiftDrawer(todayKey())}
          >
            Thêm ca
          </Button>
        </Space>
      </div>

      <Card className="calendar-card" styles={{ body: { padding: isMobile ? 8 : 16 } }}>
        <Calendar
          className="attendance-calendar"
          value={calendarValue}
          headerRender={() => null}
          onSelect={(value) => {
            selectDate(value.format('YYYY-MM-DD'))
          }}
          cellRender={(current, info) => {
            if (info.type !== 'date') return info.originNode
            return renderCell(current)
          }}
        />
      </Card>

      <div className="page-footnote">
        <SunOutlined /> Nhấn vào một ngày để xem, thêm hoặc sửa các ca trong ngày.
      </div>

      <BulkAttendanceDrawer open={bulkOpen} onClose={() => setBulkOpen(false)} />

      <Drawer
        open={dayOpen}
        onClose={() => setDayOpen(false)}
        width={isMobile ? '100%' : 480}
        title={
          selectedDate ? (
            <Space direction="vertical" size={0}>
              <span>
                {weekday(selectedDate)}, {formatDate(selectedDate)}
              </span>
              <Text type="secondary" style={{ fontWeight: 400, fontSize: 13 }}>
                {selectedShifts.length} ca ·{' '}
                {formatHours(selectedDay?.workedMinutes ?? 0)} ·{' '}
                {formatMoney(selectedDay?.totalWage ?? 0, settings.currency)}
              </Text>
            </Space>
          ) : (
            'Chi tiết ngày'
          )
        }
        extra={
          <Button
            type="primary"
            size="small"
            icon={<PlusOutlined />}
            onClick={() => {
              if (selectedDate) {
                setDayOpen(false)
                openShiftDrawer(selectedDate)
              }
            }}
          >
            Thêm ca
          </Button>
        }
      >
        {selectedDate && templates.length > 0 && (
          <div className="day-quick">
            <Text type="secondary" className="day-quick-label">
              Thêm nhanh từ mẫu
            </Text>
            <div className="day-quick-grid">
              {templates.map((template) => {
                const meta = shiftTypeMeta(template.type)
                return (
                  <Button
                    key={template.id}
                    className="day-quick-btn"
                    onClick={() => void handleQuickAdd(template)}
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

        {!selectedDate ? null : selectedShifts.length === 0 ? (
          <Empty
            description="Chưa có ca làm trong ngày này"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          >
            <Button
              type="primary"
              icon={<CalendarOutlined />}
              onClick={() => {
                setDayOpen(false)
                openShiftDrawer(selectedDate)
              }}
            >
              Chấm công ngày này
            </Button>
          </Empty>
        ) : (
          <List
            dataSource={selectedShifts}
            renderItem={(shift) => {
              const meta = shiftTypeMeta(shift.type)
              const calc = selectedDay?.shifts.find((item) => item.shift.id === shift.id)
              const overnight = timeToMinutes(shift.end) < timeToMinutes(shift.start)
              return (
                <div className="day-shift-card" key={shift.id}>
                  <div className="day-shift-head">
                    <Space size={6} wrap>
                      <Tag color={meta.color} bordered={false}>
                        {meta.label}
                      </Tag>
                      <Text strong>{shift.name}</Text>
                    </Space>
                    <Space size={2}>
                      <Button
                        type="text"
                        icon={<EditOutlined />}
                        aria-label="Sửa ca"
                        onClick={() => {
                          setDayOpen(false)
                          openShiftDrawer(shift.date, shift)
                        }}
                      />
                      <Button
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        aria-label="Xóa ca"
                        onClick={() =>
                          handleDelete(
                            shift.id,
                            `${shift.name} · ${shift.start}–${shift.end} (${formatDate(shift.date)})`,
                          )
                        }
                      />
                    </Space>
                  </div>
                  <div className="day-shift-meta">
                    {shift.start} – {shift.end}
                    {overnight ? ' (qua đêm)' : ''} ·{' '}
                    {formatDuration(calc?.workedMinutes ?? 0)}
                    {shift.rateOverride != null
                      ? ` · lương riêng ${formatMoney(shift.rateOverride, settings.currency)}/h`
                      : ''}
                  </div>
                  {shift.note && <div className="day-shift-note">{shift.note}</div>}
                  {calc && (
                    <div className="day-shift-pay">
                      <Space size={12} wrap>
                        <span>Thường {formatDuration(calc.normalMinutes)}</span>
                        {calc.overtimeMinutes > 0 && (
                          <span className="ot-text">
                            Tăng ca {formatDuration(calc.overtimeMinutes)}
                          </span>
                        )}
                      </Space>
                      <Text strong>{formatMoney(calc.wage, settings.currency)}</Text>
                    </div>
                  )}
                </div>
              )
            }}
          />
        )}

        {selectedDay && selectedShifts.length > 0 && (
          <>
            <Divider />
            <div className="day-summary">
              <div>
                <Text type="secondary">Lương ca</Text>
                <Text strong>
                  {formatMoney(selectedDay.basePay + selectedDay.overtimePay, settings.currency)}
                </Text>
              </div>
              <div>
                <Text type="secondary">Tổng ngày</Text>
                <Text strong className="day-summary-total">
                  {formatMoney(selectedDay.totalWage, settings.currency)}
                </Text>
              </div>
            </div>
          </>
        )}
      </Drawer>
    </div>
  )
}
