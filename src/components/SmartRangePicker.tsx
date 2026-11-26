import { CalendarOutlined } from '@ant-design/icons'
import { Button, DatePicker, Drawer, Grid } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useState } from 'react'
import CalendarPanel from './CalendarPanel'

export interface RangePreset {
  label: string
  value: [Dayjs, Dayjs]
}

interface Props {
  value: [Dayjs, Dayjs]
  onChange: (value: [Dayjs, Dayjs]) => void
  presets: RangePreset[]
}

export default function SmartRangePicker({ value, onChange, presets }: Props) {
  const { RangePicker } = DatePicker
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md
  const [open, setOpen] = useState(false)
  const [start, setStart] = useState<Dayjs | null>(value[0] ?? null)
  const [end, setEnd] = useState<Dayjs | null>(value[1] ?? null)
  const [viewMonth, setViewMonth] = useState<Dayjs>(value[0] ?? dayjs())

  if (!isMobile) {
    return (
      <RangePicker
        value={value}
        format="DD/MM/YYYY"
        allowClear={false}
        presets={presets}
        inputReadOnly
        onChange={(values) => {
          if (values?.[0] && values[1]) onChange([values[0], values[1]])
        }}
        style={{ width: 300 }}
      />
    )
  }

  const openSheet = () => {
    setStart(value[0] ?? null)
    setEnd(value[1] ?? null)
    setViewMonth(value[0] ?? dayjs())
    setOpen(true)
  }

  const pickDay = (day: Dayjs) => {
    if (!start || end) {
      setStart(day)
      setEnd(null)
      return
    }
    if (day.isBefore(start, 'day')) {
      setStart(day)
      setEnd(null)
      return
    }
    setEnd(day)
  }

  const choosePreset = (preset: RangePreset) => {
    setStart(preset.value[0])
    setEnd(preset.value[1])
    setViewMonth(preset.value[0])
  }

  const dayCount =
    start && end ? Math.max(1, end.startOf('day').diff(start.startOf('day'), 'day') + 1) : 0

  return (
    <>
      <Button
        type="default"
        className="smart-picker-trigger range-trigger"
        icon={<CalendarOutlined />}
        onClick={openSheet}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        {value[0].format('DD/MM/YYYY')} – {value[1].format('DD/MM/YYYY')}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        placement="bottom"
        push={false}
        height="92vh"
        className="picker-sheet"
        title="Chọn khoảng thời gian"
        destroyOnHidden
        styles={{ body: { padding: 12 }, footer: { padding: 12 } }}
        footer={
          <div className="picker-sheet-footer">
            <Button block onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button
              block
              type="primary"
              disabled={!start || !end}
              onClick={() => {
                if (start && end) onChange([start, end])
                setOpen(false)
              }}
            >
              Áp dụng
            </Button>
          </div>
        }
      >
        <div className="picker-selected">
          <span>
            {start && end
              ? `${dayCount} ngày đã chọn`
              : start
                ? 'Chọn ngày kết thúc'
                : 'Chọn ngày bắt đầu'}
          </span>
          <strong>
            {start ? start.format('DD/MM/YYYY') : '--/--/----'}
            {' – '}
            {end ? end.format('DD/MM/YYYY') : '--/--/----'}
          </strong>
        </div>

        <div className="picker-presets">
          {presets.map((preset) => (
            <Button key={preset.label} size="small" onClick={() => choosePreset(preset)}>
              {preset.label}
            </Button>
          ))}
        </div>

        <CalendarPanel
          key={open ? 'open' : 'closed'}
          viewMonth={viewMonth}
          onViewMonthChange={setViewMonth}
          rangeStart={start}
          rangeEnd={end}
          onSelectDay={pickDay}
        />
      </Drawer>
    </>
  )
}
