import {
  BgColorsOutlined,
  CloudDownloadOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  DesktopOutlined,
  MoonOutlined,
  SunOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  SettingOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Grid,
  Input,
  InputNumber,
  List,
  Modal,
  Row,
  Segmented,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
  Upload,
} from 'antd'
import dayjs from 'dayjs'
import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import { useThemeMode, type ThemeMode } from '../context/ThemeContext'
import { DEFAULT_SETTINGS, ROUNDING_OPTIONS, SHIFT_TYPES } from '../lib/calc'
import { exportBackup, parseBackupText } from '../lib/backup'
import type { Settings } from '../types'
import TemplateManager from './TemplateManager'

const { Text, Title, Paragraph } = Typography

interface SettingsFormValues {
  employeeName: string
  companyName: string
  currency: string
  hourlyRate: number
  overtimeEnabled: boolean
  overtimeMultiplier: number
  standardHoursPerDay: number
  rounding: Settings['rounding']
}

export default function SettingsPage() {
  const {
    settings,
    shifts,
    templates,
    saveSettings,
    importData,
    clearAllShifts,
  } = useApp()
  const { modal, message, notification } = AntApp.useApp()
  const { mode, setMode } = useThemeMode()
  const [form] = Form.useForm<SettingsFormValues>()
  const currency = Form.useWatch('currency', form) || '₫'
  const overtimeEnabled = Form.useWatch('overtimeEnabled', form) ?? settings.overtimeEnabled
  const standardHours = Form.useWatch('standardHoursPerDay', form) ?? settings.standardHoursPerDay
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md

  const [deleteOpen, setDeleteOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [templatesOpen, setTemplatesOpen] = useState(false)

  useEffect(() => {
    form.setFieldsValue(settings)
  }, [form, settings])

  const uniqueDays = useMemo(() => new Set(shifts.map((shift) => shift.date)).size, [shifts])

  const handleSave = async (values: SettingsFormValues) => {
    const next: Settings = {
      employeeName: (values.employeeName ?? '').trim(),
      companyName: (values.companyName ?? '').trim(),
      currency: (values.currency ?? '₫').trim() || '₫',
      hourlyRate: Math.max(0, Number(values.hourlyRate) || 0),
      overtimeEnabled: Boolean(values.overtimeEnabled),
      overtimeMultiplier: Math.max(1, Number(values.overtimeMultiplier) || 1),
      standardHoursPerDay: Math.min(24, Math.max(0, Number(values.standardHoursPerDay) || 0)),
      rounding: values.rounding,
    }
    try {
      await saveSettings(next)
      message.success('Đã lưu cài đặt')
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không lưu được cài đặt')
    }
  }

  const handleBackup = () => {
    exportBackup(settings, shifts, templates)
    message.success(`Đã tải file sao lưu (${shifts.length} ca, ${templates.length} mẫu)`)
  }

  const handleImport = async (file: File) => {
    try {
      const text = await file.text()
      const parsed = parseBackupText(text)
      modal.confirm({
        title: 'Khôi phục từ file sao lưu?',
        content: (
          <Space direction="vertical" size={4}>
            <Text>
              File có <strong>{parsed.shifts.length} ca</strong> làm và cài đặt tính lương
              {parsed.templates
                ? `, ${parsed.templates.length} mẫu ca`
                : ' (không kèm mẫu ca)'}.
            </Text>
            <Text type="danger">
              Toàn bộ {shifts.length} ca hiện tại sẽ bị thay thế. Hành động không thể hoàn tác.
            </Text>
          </Space>
        ),
        okText: 'Khôi phục',
        cancelText: 'Hủy',
        okButtonProps: { danger: true },
        onOk: async () => {
          await importData(parsed.settings, parsed.shifts, parsed.templates)
          message.success(`Đã khôi phục ${parsed.shifts.length} ca`)
          if (parsed.skipped > 0) {
            notification.warning({
              message: 'Một số ca bị bỏ qua',
              description: `${parsed.skipped} ca không hợp lệ đã được bỏ qua khi khôi phục.`,
            })
          }
        },
      })
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không đọc được file sao lưu')
    }
  }

  const handleResetSettings = () => {
    modal.confirm({
      title: 'Khôi phục cài đặt mặc định?',
      content: 'Mức lương, hệ số tăng ca và quy tắc làm tròn sẽ trở về mặc định.',
      okText: 'Đặt lại',
      cancelText: 'Hủy',
      onOk: async () => {
        await saveSettings(DEFAULT_SETTINGS)
        message.success('Đã đặt lại cài đặt')
      },
    })
  }

  const handleClearAll = async () => {
    try {
      await clearAllShifts()
      setDeleteOpen(false)
      setConfirmText('')
      message.success('Đã xóa toàn bộ dữ liệu chấm công')
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không xóa được dữ liệu')
    }
  }

  return (
    <div className="page settings-page">
      <div className="page-heading">
        <div>
          <Title level={3} className="page-title">
            Cài đặt
          </Title>
          <Text type="secondary">
            Thiết lập mức lương, tăng ca và quản lý dữ liệu.
          </Text>
        </div>
      </div>

      <Card
        title={
          <Space>
            <BgColorsOutlined />
            Giao diện
          </Space>
        }
      >
        <div className="appearance-row">
          <div>
            <Text strong>Chế độ hiển thị</Text>
            <Paragraph type="secondary" style={{ margin: 0 }}>
              Chọn sáng, tối hoặc tự động theo cài đặt hệ thống. Lựa chọn được lưu trên thiết bị này.
            </Paragraph>
          </div>
          <Segmented
            block={isMobile}
            value={mode}
            onChange={(value) => setMode(value as ThemeMode)}
            options={[
              { label: 'Sáng', value: 'light', icon: <SunOutlined /> },
              { label: 'Tối', value: 'dark', icon: <MoonOutlined /> },
              { label: 'Hệ thống', value: 'system', icon: <DesktopOutlined /> },
            ]}
          />
        </div>
      </Card>

      <Form<SettingsFormValues>
        form={form}
        layout="vertical"
        requiredMark="optional"
        onFinish={handleSave}
      >
        <Card
          title={
            <Space>
              <SettingOutlined />
              Quy tắc tính lương
            </Space>
          }
          extra={
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />}>
              Lưu cài đặt
            </Button>
          }
        >
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="employeeName" label="Tên nhân viên">
                <Input placeholder="VD: Nguyễn Văn A" maxLength={80} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="companyName" label="Công ty / đơn vị">
                <Input placeholder="Hiển thị trên bảng lương" maxLength={100} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item
                name="hourlyRate"
                label="Lương cơ bản / giờ"
                rules={[{ required: true, message: 'Nhập lương/giờ' }]}
              >
                <InputNumber
                  min={0}
                  step={1000}
                  style={{ width: '100%' }}
                  addonAfter={currency}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item name="currency" label="Đơn vị tiền tệ">
                <Input maxLength={6} placeholder="₫" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item
                name="overtimeEnabled"
                label="Tính tăng ca"
                valuePropName="checked"
                tooltip="Tắt để trả toàn bộ giờ làm theo lương thường, không áp dụng hệ số"
              >
                <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item
                name="overtimeMultiplier"
                label="Hệ số tăng ca"
                tooltip="Lương giờ tăng ca = lương/giờ × hệ số"
              >
                <InputNumber
                  min={1}
                  max={5}
                  step={0.1}
                  precision={2}
                  style={{ width: '100%' }}
                  addonAfter="×"
                  disabled={!overtimeEnabled}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item
                name="standardHoursPerDay"
                label="Giờ chuẩn / ngày"
                tooltip="Tổng giờ làm trong ngày vượt mốc này sẽ tính tăng ca"
              >
                <InputNumber
                  min={0}
                  max={24}
                  step={0.5}
                  style={{ width: '100%' }}
                  addonAfter="giờ"
                  disabled={!overtimeEnabled}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item
                name="rounding"
                label="Làm tròn giờ"
                tooltip="Áp dụng cho thời gian làm việc của từng ca"
              >
                <Select options={ROUNDING_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>

          <Alert
            type="info"
            showIcon
            style={{ marginTop: 4 }}
            message="Cách tính"
            description={
              <div className="formula-list">
                <span>
                  {overtimeEnabled
                    ? 'Lương ca = giờ thường × lương/giờ + giờ tăng ca × lương/giờ × hệ số.'
                    : 'Tăng ca đang tắt: toàn bộ giờ làm được trả theo lương/giờ thường.'}
                </span>
                <span>
                  {overtimeEnabled
                    ? `Tăng ca tính theo tổng giờ trong ngày vượt mốc ${standardHours} giờ. `
                    : ''}
                  Ca qua đêm tự động cộng 24 giờ.
                </span>
              </div>
            }
          />
        </Card>
      </Form>

      <Card
        title={
          <Space>
            <SettingOutlined />
            Mẫu ca làm việc
          </Space>
        }
        extra={
          <Button icon={<PlusOutlined />} onClick={() => setTemplatesOpen(true)}>
            Quản lý mẫu
          </Button>
        }
      >
        <Space direction="vertical" size={10} style={{ width: '100%' }}>
          <Text type="secondary">
            {templates.length > 0
              ? `${templates.length} mẫu ca đã lưu. Chọn mẫu khi thêm ca để tự điền giờ.`
              : 'Chưa có mẫu ca. Tạo mẫu để chấm công nhanh hơn.'}
          </Text>
          <Space wrap size={[6, 6]}>
            {templates.map((template) => {
              const meta = SHIFT_TYPES.find((type) => type.value === template.type)
              return (
                <Tag
                  key={template.id}
                  bordered={false}
                  color={meta?.color}
                  className="template-tag"
                  onClick={() => setTemplatesOpen(true)}
                >
                  {template.name} · {template.start}–{template.end}
                </Tag>
              )
            })}
          </Space>
        </Space>
      </Card>

      <Card
        title={
          <Space>
            <CloudDownloadOutlined />
            Dữ liệu &amp; sao lưu
          </Space>
        }
        extra={
          <Tag bordered={false} color="purple">
            IndexedDB
          </Tag>
        }
      >
        <Row gutter={[16, 16]}>
          <Col xs={24} md={14}>
            <List
              className="data-list"
              dataSource={[
                {
                  label: 'Tổng số ca làm',
                  value: `${shifts.length} ca`,
                },
                {
                  label: 'Số ngày có chấm công',
                  value: `${uniqueDays} ngày`,
                },
                {
                  label: 'Lưu trữ',
                  value: 'Trình duyệt này (IndexedDB)',
                },
              ]}
              renderItem={(item) => (
                <List.Item>
                  <Text type="secondary">{item.label}</Text>
                  <Text strong>{item.value}</Text>
                </List.Item>
              )}
            />
          </Col>
          <Col xs={24} md={10}>
            <Space direction="vertical" style={{ width: '100%' }} size={10}>
              <Button
                block
                icon={<CloudDownloadOutlined />}
                onClick={handleBackup}
              >
                Sao lưu JSON
              </Button>
              <Upload
                accept=".json,application/json"
                showUploadList={false}
                beforeUpload={(file) => {
                  void handleImport(file as File)
                  return false
                }}
              >
                <Button block icon={<CloudUploadOutlined />}>
                  Khôi phục từ JSON
                </Button>
              </Upload>
              <Text type="secondary" className="settings-hint">
                Nên sao lưu định kỳ để tránh mất dữ liệu khi xóa dữ liệu trình duyệt.
              </Text>
            </Space>
          </Col>
        </Row>
      </Card>

      <Card
        title={
          <Space>
            <WarningOutlined style={{ color: '#ef4444' }} />
            Vùng nguy hiểm
          </Space>
        }
        className="danger-card"
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <div className="danger-row">
            <div>
              <Text strong>Xóa toàn bộ ca làm</Text>
              <Paragraph type="secondary" style={{ margin: 0 }}>
                Xóa {shifts.length} ca chấm công. Cài đặt lương vẫn được giữ lại.
              </Paragraph>
            </div>
            <Button danger icon={<DeleteOutlined />} onClick={() => setDeleteOpen(true)}>
              Xóa dữ liệu
            </Button>
          </div>
          <Divider style={{ margin: 0 }} />
          <div className="danger-row">
            <div>
              <Text strong>Đặt lại cài đặt lương</Text>
              <Paragraph type="secondary" style={{ margin: 0 }}>
                Khôi phục lương/giờ và hệ số tăng ca về mặc định.
              </Paragraph>
            </div>
            <Button icon={<ReloadOutlined />} onClick={handleResetSettings}>
              Đặt lại
            </Button>
          </div>
          <Divider style={{ margin: 0 }} />
          <div className="danger-row">
            <div>
              <Text strong>Hôm nay</Text>
              <Paragraph type="secondary" style={{ margin: 0 }}>
                Hôm nay là {dayjs().format('DD/MM/YYYY')}.
              </Paragraph>
            </div>
            <Text type="secondary">{isMobile ? 'Mobile' : 'Desktop'} · v1.0</Text>
          </div>
        </Space>
      </Card>

      <TemplateManager open={templatesOpen} onClose={() => setTemplatesOpen(false)} />

      <Modal
        open={deleteOpen}
        title="Xóa toàn bộ dữ liệu chấm công?"
        okText="Xóa tất cả"
        cancelText="Hủy"
        okButtonProps={{
          danger: true,
          disabled: confirmText.trim().toUpperCase() !== 'XOA',
        }}
        onOk={handleClearAll}
        onCancel={() => {
          setDeleteOpen(false)
          setConfirmText('')
        }}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Alert
            type="error"
            showIcon
            message="Hành động không thể hoàn tác"
            description={`Toàn bộ ${shifts.length} ca làm sẽ bị xóa vĩnh viễn. Hãy sao lưu trước nếu cần.`}
          />
          <div>
            <Text>
              Nhập <Text code>XOA</Text> để xác nhận:
            </Text>
            <Input
              value={confirmText}
              onChange={(event) => setConfirmText(event.target.value)}
              placeholder="XOA"
              style={{ marginTop: 6 }}
              autoComplete="off"
            />
          </div>
        </Space>
      </Modal>
    </div>
  )
}
