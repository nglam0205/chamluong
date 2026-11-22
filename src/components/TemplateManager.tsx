import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SaveOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import {
  App as AntApp,
  Button,
  Col,
  Divider,
  Empty,
  Form,
  Input,
  List,
  Modal,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useState } from 'react'
import { useApp } from '../context/AppContext'
import { SHIFT_TYPES, shiftTypeMeta, spanMinutes } from '../lib/calc'
import { formatDuration } from '../lib/format'
import type { ShiftType } from '../types'
import SmartTimePicker from './SmartTimePicker'

const { Text } = Typography

interface Props {
  open: boolean
  onClose: () => void
}

interface TemplateFormValues {
  name: string
  type: ShiftType
  start: Dayjs
  end: Dayjs
}

const defaultValues: Partial<TemplateFormValues> = {
  name: 'Ca mới',
  type: 'office',
  start: dayjs('2000-01-01 08:00:00'),
  end: dayjs('2000-01-01 17:00:00'),
}

export default function TemplateManager({ open, onClose }: Props) {
  const { templates, addTemplate, updateTemplate, deleteTemplate } = useApp()
  const { modal, message } = AntApp.useApp()
  const [form] = Form.useForm<TemplateFormValues>()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const start = Form.useWatch('start', form) as Dayjs | null | undefined
  const end = Form.useWatch('end', form) as Dayjs | null | undefined

  const resetForm = () => {
    setEditingId(null)
    form.resetFields()
    form.setFieldsValue(defaultValues)
  }

  useEffect(() => {
    if (open) resetForm()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const startEdit = (id: string) => {
    const template = templates.find((item) => item.id === id)
    if (!template) return
    setEditingId(id)
    form.setFieldsValue({
      name: template.name,
      type: template.type,
      start: dayjs(`2000-01-01 ${template.start}:00`),
      end: dayjs(`2000-01-01 ${template.end}:00`),
    })
  }

  const handleSubmit = async (values: TemplateFormValues) => {
    setSaving(true)
    try {
      const input = {
        name: values.name.trim(),
        type: values.type,
        start: values.start.format('HH:mm'),
        end: values.end.format('HH:mm'),
      }
      if (editingId) {
        await updateTemplate(editingId, input)
        message.success('Đã cập nhật mẫu ca')
      } else {
        await addTemplate(input)
        message.success('Đã thêm mẫu ca')
      }
      resetForm()
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không lưu được mẫu ca')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = (id: string) => {
    const template = templates.find((item) => item.id === id)
    if (!template) return
    modal.confirm({
      title: 'Xóa mẫu ca?',
      content: `${template.name} · ${template.start}–${template.end}. Các ca đã chấm không bị ảnh hưởng.`,
      okText: 'Xóa mẫu',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: async () => {
        await deleteTemplate(id)
        if (editingId === id) resetForm()
        message.success('Đã xóa mẫu ca')
      },
    })
  }

  const duration =
    start && end ? spanMinutes(start.format('HH:mm'), end.format('HH:mm')) : 0

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={640}
      title="Mẫu ca làm việc"
      forceRender
      destroyOnHidden={false}
      styles={{ body: { maxHeight: '76vh', overflowY: 'auto' } }}
    >
      <Text type="secondary">
        Mẫu ca giúp điền nhanh giờ làm. Thay đổi mẫu không ảnh hưởng các ca đã chấm.
      </Text>

      <Divider style={{ margin: '14px 0' }} />

      <Form<TemplateFormValues>
        form={form}
        layout="vertical"
        requiredMark="optional"
        onFinish={handleSubmit}
        initialValues={defaultValues}
      >
        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="name"
              label="Tên mẫu"
              rules={[{ required: true, whitespace: true, message: 'Nhập tên mẫu' }]}
            >
              <Input placeholder="VD: Ca sáng" maxLength={60} />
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
          <Col xs={12} sm={8}>
            <Form.Item
              name="start"
              label="Bắt đầu"
              rules={[{ required: true, message: 'Chọn giờ' }]}
            >
              <SmartTimePicker />
            </Form.Item>
          </Col>
          <Col xs={12} sm={8}>
            <Form.Item
              name="end"
              label="Kết thúc"
              dependencies={['start']}
              rules={[
                { required: true, message: 'Chọn giờ' },
                ({ getFieldValue }) => ({
                  validator(_, value: Dayjs | null) {
                    const startValue = getFieldValue('start') as Dayjs | null
                    if (!startValue || !value) return Promise.resolve()
                    if (startValue.format('HH:mm') === value.format('HH:mm')) {
                      return Promise.reject(new Error('Trùng giờ bắt đầu'))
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

        {start && end && (
          <div className="template-duration">
            <ThunderboltOutlined /> Thời gian làm: <strong>{formatDuration(duration)}</strong>
          </div>
        )}

        <Space style={{ marginTop: 4 }}>
          <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>
            {editingId ? 'Cập nhật mẫu' : 'Thêm mẫu'}
          </Button>
          {editingId && (
            <Button onClick={resetForm}>Hủy sửa</Button>
          )}
        </Space>
      </Form>

      <Divider style={{ margin: '16px 0 8px' }}>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {templates.length} mẫu đã lưu
        </Text>
      </Divider>

      {templates.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có mẫu ca" />
      ) : (
        <List
          className="template-list"
          dataSource={templates}
          renderItem={(template) => {
            const meta = shiftTypeMeta(template.type)
            return (
              <List.Item
                actions={[
                  <Button
                    key="edit"
                    type="text"
                    icon={<EditOutlined />}
                    aria-label="Sửa mẫu"
                    onClick={() => startEdit(template.id)}
                  />,
                  <Button
                    key="delete"
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label="Xóa mẫu"
                    onClick={() => handleDelete(template.id)}
                  />,
                ]}
              >
                <List.Item.Meta
                  title={
                    <Space size={6} wrap>
                      <Text strong>{template.name}</Text>
                      <Tag color={meta.color} bordered={false}>
                        {meta.label}
                      </Tag>
                    </Space>
                  }
                  description={
                    <Text type="secondary">
                      {template.start} – {template.end}
                    </Text>
                  }
                />
              </List.Item>
            )
          }}
        />
      )}

      <Space style={{ marginTop: 12 }}>
        <Button icon={<PlusOutlined />} onClick={resetForm}>
          Mẫu mới
        </Button>
        <Button onClick={onClose}>Đóng</Button>
      </Space>
    </Modal>
  )
}
