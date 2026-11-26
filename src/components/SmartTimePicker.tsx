import { ClockCircleOutlined } from '@ant-design/icons'
import { Button, Drawer, Grid, Input, Popover } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useState } from 'react'
import { pad2, parseTimeInput } from '../lib/time'

interface Props {
  id?: string
  value?: Dayjs | null
  onChange?: (value: Dayjs | null) => void
  placeholder?: string
  disabled?: boolean
}

const POPULAR_TIMES = ['06:00', '07:00', '08:00', '12:00', '13:00', '17:00', '18:00', '22:00']
const HOURS = Array.from({ length: 24 }, (_, index) => index)
const MINUTES = Array.from({ length: 12 }, (_, index) => index * 5)

function atTime(time: string): Dayjs {
  return dayjs(`2000-01-01 ${time}:00`)
}

export default function SmartTimePicker({
  id,
  value,
  onChange,
  placeholder = 'HH:mm',
  disabled,
}: Props) {
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md
  const [text, setText] = useState(value ? value.format('HH:mm') : '')
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')

  useEffect(() => {
    setText(value ? value.format('HH:mm') : '')
    setError(false)
  }, [value])

  const commit = (raw: string) => {
    const parsed = parseTimeInput(raw)
    if (!parsed) {
      setError(raw.trim().length > 0)
      return
    }
    setError(false)
    setText(parsed)
    if (!value || value.format('HH:mm') !== parsed) onChange?.(atTime(parsed))
  }

  const openPanel = () => {
    const parsed = parseTimeInput(text) ?? (value ? value.format('HH:mm') : '')
    setDraft(parsed)
    setError(false)
    setOpen(true)
  }

  const draftTime = parseTimeInput(draft)
  const baseHour = draftTime ? Number(draftTime.slice(0, 2)) : value?.hour() ?? dayjs().hour()
  const baseMinute = draftTime ? Number(draftTime.slice(3, 5)) : value?.minute() ?? 0
  const selected = draftTime ?? ''

  const chooseHour = (hour: number) => {
    const minute = parseTimeInput(draft)?.slice(3, 5) ?? pad2(baseMinute)
    setDraft(`${pad2(hour)}:${minute}`)
  }

  const chooseMinute = (minute: number) => {
    const hour = parseTimeInput(draft)?.slice(0, 2) ?? pad2(baseHour)
    setDraft(`${hour}:${pad2(minute)}`)
  }

  const apply = () => {
    const parsed = parseTimeInput(draft)
    if (!parsed) {
      setError(true)
      return
    }
    setText(parsed)
    setError(false)
    if (!value || value.format('HH:mm') !== parsed) onChange?.(atTime(parsed))
    setOpen(false)
  }

  const panel = (
      <div className={`smart-time-panel${isMobile ? ' is-sheet' : ''}`}>
        <div className="smart-time-head">
          <span>Chọn giờ</span>
          <strong>{draft || '--:--'}</strong>
        </div>

        <div className="smart-time-popular">
          {POPULAR_TIMES.map((time) => (
            <Button
              key={time}
              size="small"
              type={selected === time ? 'primary' : 'default'}
              onClick={() => setDraft(time)}
            >
              {time}
            </Button>
          ))}
        </div>

        <div className="smart-time-caption">Giờ</div>
        <div className="smart-time-grid hours">
          {HOURS.map((hour) => (
            <Button
              key={hour}
              size="small"
              type={baseHour === hour ? 'primary' : 'default'}
              aria-label={`${hour} giờ`}
              onClick={() => chooseHour(hour)}
            >
              {pad2(hour)}
            </Button>
          ))}
        </div>

        <div className="smart-time-caption">Phút</div>
        <div className="smart-time-grid minutes">
          {MINUTES.map((minute) => (
            <Button
              key={minute}
              size="small"
              type={baseMinute === minute ? 'primary' : 'default'}
              aria-label={`${minute} phút`}
              onClick={() => chooseMinute(minute)}
            >
              {pad2(minute)}
            </Button>
          ))}
        </div>

        <div className="smart-time-actions">
          <Button size="small" onClick={() => setDraft(dayjs().format('HH:mm'))}>
            Bây giờ
          </Button>
          <Button size="small" type="primary" onClick={apply}>
            Chọn giờ
          </Button>
        </div>
      </div>
  )

  const trigger = (
    <Button
      type="text"
      size="small"
      htmlType="button"
      disabled={disabled}
      icon={<ClockCircleOutlined />}
      aria-label="Chọn giờ nhanh"
      aria-haspopup="dialog"
      className="smart-time-trigger"
      onClick={isMobile ? openPanel : undefined}
    />
  )

  return (
    <div className="smart-time">
      <Input
        id={id}
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        status={error ? 'error' : undefined}
        autoComplete="off"
        enterKeyHint="done"
        suffix={
          isMobile ? (
            trigger
          ) : (
            <Popover
              open={open}
              onOpenChange={(next) => {
                if (next) openPanel()
                else setOpen(false)
              }}
              trigger="click"
              placement="bottomLeft"
              content={panel}
              destroyOnHidden
            >
              {trigger}
            </Popover>
          )
        }
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          if (error) setError(false)
          if (next.trim() === '') onChange?.(null)
        }}
        onBlur={() => commit(text)}
        onPressEnter={(event) => {
          event.preventDefault()
          commit(text)
        }}
      />
      {error && <span className="smart-time-error">Giờ không hợp lệ. Ví dụ: 08:30</span>}

      {isMobile ? (
        <>
          <Button
            type="text"
            size="small"
            className="smart-time-inline-trigger"
            icon={<ClockCircleOutlined />}
            onClick={openPanel}
            disabled={disabled}
          >
            Chọn nhanh
          </Button>
          <Drawer
            open={open}
            onClose={() => setOpen(false)}
            placement="bottom"
            push={false}
            height="auto"
            className="picker-sheet time-sheet"
            title="Chọn giờ"
            destroyOnHidden
            styles={{ body: { padding: 12 }, footer: { padding: 12 } }}
            footer={
              <div className="picker-sheet-footer">
                <Button block onClick={() => setOpen(false)}>
                  Hủy
                </Button>
                <Button block type="primary" onClick={apply}>
                  Chọn giờ
                </Button>
              </div>
            }
          >
            {panel}
          </Drawer>
        </>
      ) : null}
    </div>
  )
}
