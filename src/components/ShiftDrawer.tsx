import {
  ClockCircleOutlined,
  DeleteOutlined,
  MoonOutlined,
  SaveOutlined,
  SettingOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App as AntApp,
  Button,
  Col,
  Divider,
  Drawer,
  Form,
  Grid,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import {
  roundMinutes,
  SHIFT_TYPES,
  shiftTypeMeta,
  spanMinutes,
  timeToMinutes,
} from '../lib/calc'
import {
  formatDate,
  formatDuration,
  formatMoney,
  formatNumber,
  weekday,
} from '../lib/format'
import type { ShiftInput, ShiftTemplate, ShiftType } from '../types'
import SmartDatePicker from './SmartDatePicker'
import SmartTimePicker from './SmartTimePicker'
import TemplateManager from './TemplateManager'

const { Text } = Typography

interface FormValues {
  date: Dayjs
  name: string
  type: ShiftType
  start: Dayjs
  end: Dayjs
  rateOverride?: number | null
  note?: string
}

function atTime(time: string): Dayjs {
  return dayjs(`2000-01-01 ${time}:00`)
}

export default function ShiftDrawer() {
  const {
    shiftDrawer: state,
    closeShiftDrawer,
    addShift,
    updateShift,
    deleteShift,
    templates,
    settings,
  } = useApp()
  const { modal, message } = AntApp.useApp()
  const [form] = Form.useForm<FormValues>()
  const [templateOpen, setTemplateOpen] = useState(false)
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md
  const editing = state.shift

  const start = Form.useWatch('start', form) as Dayjs | null | undefined
  const end = Form.useWatch('end', form) as Dayjs | null | undefined
  const rateOverride = Form.useWatch('rateOverride', form) as number | null | undefined
  const type = Form.useWatch('type', form) as ShiftType | undefined

  useEffect(() => {
    if (!state.open) return
    if (editing) {
      form.setFieldsValue({
        date: dayjs(editing.date),
        name: editing.name,
        type: editing.type,
        start: atTime(editing.start),
        end: atTime(editing.end),
        rateOverride: editing.rateOverride ?? null,
        note: editing.note ?? '',
      })
    } else {
      form.setFieldsValue({
        date: dayjs(state.date),
        name: 'Hành chính',
        type: 'office',
        start: atTime('08:00'),
        end: atTime('17:00'),
        rateOverride: null,
        note: '',
      })
    }
  }, [editing, form, state.date, state.open])

  const applyTemplate = (template: ShiftTemplate) => {
    form.setFieldsValue({
      name: template.name,
      type: template.type,
      start: atTime(template.start),
      end: atTime(template.end),
    })
  }

  const preview = useMemo(() => {
    if (!start || !end) return null
    const gross = spanMinutes(start.format('HH:mm'), end.format('HH:mm'))
    if (gross === 0) return { invalid: true as const }
    const rounded = roundMinutes(gross, settings.rounding)
    const rate =
      rateOverride != null && Number.isFinite(rateOverride) ? Number(rateOverride) : settings.hourlyRate
    return {
      invalid: false as const,
      gross,
      rounded,
      overnight: gross > 1440 - timeToMinutes(start.format('HH:mm')),
      pay: Math.round((rounded / 60) * rate),
    }
  }, [end, rateOverride, settings.hourlyRate, settings.rounding, start])

  const handleFinish = async (values: FormValues) => {
    const input: ShiftInput = {
      date: values.date.format('YYYY-MM-DD'),
      name: values.name.trim(),
      type: values.type,
      start: values.start.format('HH:mm'),
      end: values.end.format('HH:mm'),
      rateOverride: values.rateOverride ?? null,
      note: values.note ?? '',
    }
    try {
      if (editing) await updateShift(editing.id, input)
      else await addShift(input)
      setTemplateOpen(false)
      closeShiftDrawer()
      form.resetFields()
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không lưu được ca làm')
    }
  }

  const handleDelete = () => {
    if (!editing) return
    modal.confirm({
      title: 'Xóa ca làm này?',
      content: `${editing.name} · ${weekday(editing.date)}, ${formatDate(editing.date)} (${editing.start}–${editing.end})`,
      okText: 'Xóa ca',
      cancelText: 'Giữ lại',
      okButtonProps: { danger: true },
      onOk: async () => {
        await deleteShift(editing.id)
        setTemplateOpen(false)
        closeShiftDrawer()
        form.resetFields()
      },
    })
  }

  return (
    <>
    <Drawer
      open={state.open}
      forceRender
      onClose={() => {
        setTemplateOpen(false)
        closeShiftDrawer()
      }}
      width={isMobile ? '100%' : 480}
      title={
        <Space>
          <ClockCircleOutlined />
          <span>{editing ? 'Sửa ca làm' : 'Thêm ca làm'}</span>
          {editing && (
            <Tag color={shiftTypeMeta(editing.type).color} bordered={false}>
              {shiftTypeMeta(editing.type).label}
            </Tag>
          )}
        </Space>
      }
      footer={
        <div className="drawer-footer">
          {editing ? (
            <Button danger icon={<DeleteOutlined />} onClick={handleDelete}>
              Xóa
            </Button>
          ) : (
            <span />
          )}
          <Space>
            <Button onClick={closeShiftDrawer}>Hủy</Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={() => form.submit()}
            >
              {editing ? 'Lưu thay đổi' : 'Thêm ca'}
            </Button>
          </Space>
        </div>
      }
    >
      <Form<FormValues>
        form={form}
        layout="vertical"
        requiredMark="optional"
        onFinish={handleFinish}
        className="shift-form"
      >
        <div className="preset-head">
          <Text type="secondary">Chọn nhanh ca mẫu</Text>
          <Button
            type="link"
            size="small"
            icon={<SettingOutlined />}
            onClick={() => setTemplateOpen(true)}
          >
            Quản lý mẫu
          </Button>
        </div>
        {templates.length === 0 ? (
          <div className="preset-empty">
            <Text type="secondary">Chưa có mẫu ca. </Text>
            <Button type="link" size="small" onClick={() => setTemplateOpen(true)}>
              Tạo mẫu đầu tiên
            </Button>
          </div>
        ) : (
          <Space wrap size={[6, 6]} className="preset-list">
            {templates.map((template) => (
              <Button
                key={template.id}
                size="small"
                onClick={() => applyTemplate(template)}
                className={`preset-btn${type === template.type ? ' is-active' : ''}`}
              >
                {template.name} · {template.start}–{template.end}
              </Button>
            ))}
          </Space>
        )}

        <Divider style={{ margin: '16px 0' }} />

        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="date"
              label="Ngày làm"
              rules={[{ required: true, message: 'Chọn ngày làm' }]}
            >
              <SmartDatePicker />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="type"
              label="Loại ca"
              rules={[{ required: true, message: 'Chọn loại ca' }]}
            >
              <Select
                options={SHIFT_TYPES.map((item) => ({
                  value: item.value,
                  label: (
                    <span className="select-option">
                      <i className="dot" style={{ background: item.color }} />
                      {item.label}
                    </span>
                  ),
                }))}
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          name="name"
          label="Tên ca"
          rules={[{ required: true, whitespace: true, message: 'Nhập tên ca' }]}
        >
          <Input placeholder="VD: Ca sáng, Hành chính…" maxLength={60} showCount />
        </Form.Item>

        <Row gutter={12}>
          <Col xs={12}>
            <Form.Item
              name="start"
              label="Bắt đầu"
              rules={[{ required: true, message: 'Chọn giờ bắt đầu' }]}
            >
              <SmartTimePicker />
            </Form.Item>
          </Col>
          <Col xs={12}>
            <Form.Item
              name="end"
              label="Kết thúc"
              dependencies={['start']}
              rules={[
                { required: true, message: 'Chọn giờ kết thúc' },
                ({ getFieldValue }) => ({
                  validator(_, value: Dayjs | null) {
                    const startValue = getFieldValue('start') as Dayjs | null
                    if (!startValue || !value) return Promise.resolve()
                    const gross = spanMinutes(
                      startValue.format('HH:mm'),
                      value.format('HH:mm'),
                    )
                    if (gross === 0) {
                      return Promise.reject(
                        new Error('Giờ kết thúc phải khác giờ bắt đầu'),
                      )
                    }
                    return Promise.resolve()
                  },
                }),
              ]}
            >
              <SmartTimePicker />
            </Form.Item>
          </Col>
        </Row>

        {preview?.overnight && (
          <Alert
            type="info"
            showIcon
            icon={<MoonOutlined />}
            message="Ca qua đêm — tự động cộng thêm 24 giờ vào giờ kết thúc."
            style={{ marginBottom: 16 }}
          />
        )}

        <Row gutter={12}>
          <Col xs={24}>
            <Form.Item
              name="rateOverride"
              label="Lương/giờ riêng"
              tooltip="Bỏ trống để dùng mức lương trong Cài đặt"
            >
              <InputNumber
                min={0}
                step={1000}
                style={{ width: '100%' }}
                placeholder={formatNumber(settings.hourlyRate)}
                addonAfter={settings.currency}
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="note" label="Ghi chú">
          <Input.TextArea rows={2} maxLength={200} showCount placeholder="Ghi chú cho ca làm…" />
        </Form.Item>

        {preview && !preview.invalid && (
          <div className="shift-preview">
            <div className="shift-preview-row">
              <Text type="secondary">
                <ClockCircleOutlined /> Thời gian làm
              </Text>
              <Text strong>
                {formatDuration(preview.rounded)}
              </Text>
            </div>
            <div className="shift-preview-row">
              <Text type="secondary">
                <ThunderboltOutlined /> Lương ca tạm tính
              </Text>
              <Text strong>{formatMoney(preview.pay, settings.currency)}</Text>
            </div>
            <Text type="secondary" className="shift-preview-note">
              {settings.overtimeEnabled === false
                ? 'Tăng ca đang tắt nên toàn bộ giờ tính lương thường.'
                : 'Tăng ca được tính theo tổng giờ trong ngày.'}
            </Text>
          </div>
        )}
        {preview?.invalid && (
          <Alert type="warning" showIcon message="Giờ bắt đầu và kết thúc không được trùng nhau." />
        )}
      </Form>
    </Drawer>
    <TemplateManager open={templateOpen} onClose={() => setTemplateOpen(false)} />
    </>
  )
}
