import { CalendarOutlined } from '@ant-design/icons'
import { Button, DatePicker, Drawer, Grid } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useState } from 'react'
import CalendarPanel from './CalendarPanel'

interface Props {
  id?: string
  value?: Dayjs | null
  onChange?: (value: Dayjs | null) => void
  placeholder?: string
  disabled?: boolean
}

export default function SmartDatePicker({
  id,
  value,
  onChange,
  placeholder = 'Chọn ngày',
  disabled,
}: Props) {
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Dayjs | null>(null)
  const [viewMonth, setViewMonth] = useState<Dayjs>(dayjs())

  if (!isMobile) {
    return (
      <DatePicker
        id={id}
        value={value ?? null}
        onChange={onChange}
        format="DD/MM/YYYY"
        allowClear={false}
        disabled={disabled}
        inputReadOnly
        style={{ width: '100%' }}
      />
    )
  }

  const openSheet = () => {
    const initial = value ?? dayjs()
    setDraft(value ?? null)
    setViewMonth(initial)
    setOpen(true)
  }

  return (
    <>
      <Button
        id={id}
        type="default"
        className={`smart-picker-trigger${value ? '' : ' is-placeholder'}`}
        icon={<CalendarOutlined />}
        disabled={disabled}
        onClick={openSheet}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        {value ? value.format('DD/MM/YYYY') : placeholder}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        placement="bottom"
        push={false}
        height="auto"
        className="picker-sheet"
        title="Chọn ngày"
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
              disabled={!draft}
              onClick={() => {
                onChange?.(draft)
                setOpen(false)
              }}
            >
              Xác nhận
            </Button>
          </div>
        }
      >
        <div className="picker-selected">
          <span>Ngày đã chọn</span>
          <strong>{draft ? draft.format('DD/MM/YYYY') : 'Chưa chọn'}</strong>
        </div>
        <CalendarPanel
          viewMonth={viewMonth}
          onViewMonthChange={setViewMonth}
          selected={draft}
          onSelectDay={setDraft}
        />
      </Drawer>
    </>
  )
}
