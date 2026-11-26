import { CalendarOutlined } from '@ant-design/icons'
import { Button, DatePicker, Drawer, Grid } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useState } from 'react'
import CalendarPanel from './CalendarPanel'

interface Props {
  value: string
  onChange: (month: string) => void
  disabled?: boolean
  compact?: boolean
}

export default function SmartMonthPicker({
  value,
  onChange,
  disabled,
  compact,
}: Props) {
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Dayjs>(dayjs(`${value}-01`))
  const [viewMonth, setViewMonth] = useState<Dayjs>(dayjs(`${value}-01`))

  const parsed = dayjs(`${value}-01`)

  if (!isMobile) {
    return (
      <DatePicker
        picker="month"
        allowClear={false}
        inputReadOnly
        value={parsed}
        format="MM/YYYY"
        disabled={disabled}
        onChange={(next) => {
          if (next) onChange(next.format('YYYY-MM'))
        }}
        style={{ width: compact ? 112 : '100%' }}
        aria-label="Chọn tháng"
      />
    )
  }

  const openSheet = () => {
    const initial = dayjs(`${value}-01`)
    setDraft(initial)
    setViewMonth(initial)
    setOpen(true)
  }

  return (
    <>
      <Button
        type="default"
        className={`smart-picker-trigger${compact ? ' is-compact' : ''}`}
        icon={compact ? undefined : <CalendarOutlined />}
        disabled={disabled}
        onClick={openSheet}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        {parsed.format('MM/YYYY')}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        placement="bottom"
        push={false}
        height="auto"
        className="picker-sheet"
        title="Chọn tháng"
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
              onClick={() => {
                onChange(draft.format('YYYY-MM'))
                setOpen(false)
              }}
            >
              Xác nhận
            </Button>
          </div>
        }
      >
        <div className="picker-selected">
          <span>Tháng đã chọn</span>
          <strong>{draft.format('MM/YYYY')}</strong>
        </div>
        <CalendarPanel
          key={`${value}-${open ? 'open' : 'closed'}`}
          viewMonth={viewMonth}
          onViewMonthChange={setViewMonth}
          selected={draft}
          startMode="month"
          onSelectMonth={(month) => {
            setDraft(month)
            setViewMonth(month)
          }}
        />
      </Drawer>
    </>
  )
}
