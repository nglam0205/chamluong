import { LeftOutlined, RightOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useMemo, useState } from 'react'

type PanelMode = 'date' | 'month' | 'year'

interface Props {
  viewMonth: Dayjs
  onViewMonthChange: (month: Dayjs) => void
  selected?: Dayjs | null
  rangeStart?: Dayjs | null
  rangeEnd?: Dayjs | null
  selectedDates?: Set<string>
  onSelectDay?: (date: Dayjs) => void
  onToggleDay?: (date: Dayjs) => void
  onSelectMonth?: (month: Dayjs) => void
  startMode?: 'date' | 'month'
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const MONTHS = Array.from({ length: 12 }, (_, index) => index)

function sameDay(a: Dayjs | null | undefined, b: Dayjs): boolean {
  return !!a && a.isSame(b, 'day')
}

function inRange(day: Dayjs, start?: Dayjs | null, end?: Dayjs | null): boolean {
  if (!start || !end) return false
  return day.isAfter(start, 'day') && day.isBefore(end, 'day')
}

export default function CalendarPanel({
  viewMonth,
  onViewMonthChange,
  selected,
  rangeStart,
  rangeEnd,
  selectedDates,
  onSelectDay,
  onToggleDay,
  onSelectMonth,
  startMode = 'date',
}: Props) {
  const [mode, setMode] = useState<PanelMode>(startMode)

  const days = useMemo(() => {
    const first = viewMonth.startOf('month')
    const offset = (first.day() + 6) % 7
    return Array.from({ length: 42 }, (_, index) => first.add(index - offset, 'day'))
  }, [viewMonth])

  const years = useMemo(() => {
    const startYear = Math.floor(viewMonth.year() / 12) * 12
    return Array.from({ length: 12 }, (_, index) => startYear + index)
  }, [viewMonth])

  const move = (direction: number) => {
    if (mode === 'date') onViewMonthChange(viewMonth.add(direction, 'month'))
    else if (mode === 'month') onViewMonthChange(viewMonth.add(direction, 'year'))
    else onViewMonthChange(viewMonth.add(direction * 12, 'year'))
  }

  const headerLabel =
    mode === 'date'
      ? `Tháng ${viewMonth.month() + 1}, ${viewMonth.year()}`
      : mode === 'month'
        ? String(viewMonth.year())
        : `${years[0]} – ${years[years.length - 1]}`

  const today = dayjs()

  return (
    <div className="picker-calendar">
      <div className="picker-calendar-head">
        <Button
          type="text"
          icon={<LeftOutlined />}
          aria-label={mode === 'date' ? 'Tháng trước' : mode === 'month' ? 'Năm trước' : '12 năm trước'}
          onClick={() => move(-1)}
        />
        <Button
          type="text"
          className="picker-calendar-title"
          onClick={() => {
            if (mode === 'date') setMode('month')
            else if (mode === 'month') setMode('year')
          }}
          disabled={mode === 'year'}
        >
          {headerLabel}
        </Button>
        <Button
          type="text"
          icon={<RightOutlined />}
          aria-label={mode === 'date' ? 'Tháng sau' : mode === 'month' ? 'Năm sau' : '12 năm sau'}
          onClick={() => move(1)}
        />
      </div>

      {mode === 'date' && (
        <>
          <div className="picker-weekdays">
            {WEEKDAYS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="picker-days">
            {days.map((day) => {
              const outside = day.month() !== viewMonth.month()
              const isStart = sameDay(rangeStart, day)
              const isEnd = sameDay(rangeEnd, day)
              const inSelection = selectedDates?.has(day.format('YYYY-MM-DD')) ?? false
              const classes = [
                'picker-day',
                outside ? 'is-outside' : '',
                sameDay(today, day) ? 'is-today' : '',
                sameDay(selected, day) || isStart || isEnd || inSelection ? 'is-selected' : '',
                isStart ? 'is-range-start' : '',
                isEnd ? 'is-range-end' : '',
                inRange(day, rangeStart, rangeEnd) ? 'in-range' : '',
              ]
                .filter(Boolean)
                .join(' ')

              return (
                <button
                  key={day.format('YYYY-MM-DD')}
                  type="button"
                  className={classes}
                  disabled={outside}
                  aria-label={day.format('DD/MM/YYYY')}
                  aria-pressed={sameDay(selected, day) || isStart || isEnd || inSelection}
                  onClick={() => {
                    if (outside) return
                    if (onToggleDay) onToggleDay(day)
                    else onSelectDay?.(day)
                  }}
                >
                  {day.date()}
                </button>
              )
            })}
          </div>
          <div className="picker-calendar-foot">
            <Button
              type="link"
              size="small"
              onClick={() => {
                onViewMonthChange(today)
                onSelectDay?.(today)
              }}
            >
              Hôm nay
            </Button>
          </div>
        </>
      )}

      {mode === 'month' && (
        <>
          <div className="picker-months">
            {MONTHS.map((month) => {
              const current = viewMonth.month() === month
              const value = viewMonth.month(month).startOf('month')
              return (
                <Button
                  key={month}
                  type={current ? 'primary' : 'text'}
                  className="picker-month"
                  onClick={() => {
                    onSelectMonth?.(value)
                    if (startMode === 'month') return
                    onViewMonthChange(value)
                    setMode('date')
                  }}
                >
                  Tháng {month + 1}
                </Button>
              )
            })}
          </div>
          {startMode === 'month' && (
            <div className="picker-calendar-foot">
              <Button
                type="link"
                size="small"
                onClick={() => {
                  onViewMonthChange(today)
                  onSelectMonth?.(today)
                }}
              >
                Tháng này
              </Button>
            </div>
          )}
        </>
      )}

      {mode === 'year' && (
        <div className="picker-months">
          {years.map((year) => (
            <Button
              key={year}
              type={viewMonth.year() === year ? 'primary' : 'text'}
              className="picker-month"
              onClick={() => {
                onViewMonthChange(viewMonth.year(year))
                setMode('month')
              }}
            >
              {year}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
