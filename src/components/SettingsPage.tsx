import {
  BgColorsOutlined,
  BellOutlined,
  CloudDownloadOutlined,
  CloudUploadOutlined,
  CopyOutlined,
  DeleteOutlined,
  DesktopOutlined,
  DisconnectOutlined,
  LinkOutlined,
  MoonOutlined,
  LockOutlined,
  LogoutOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  SendOutlined,
  SettingOutlined,
  SunOutlined,
  SyncOutlined,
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
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import { useThemeMode, type ThemeMode } from '../context/ThemeContext'
import { DEFAULT_SETTINGS, ROUNDING_OPTIONS, SHIFT_TYPES } from '../lib/calc'
import { parseBackupText } from '../lib/backup'
import { copyTextToClipboard } from '../lib/clipboard'
import {
  changePassword,
  clearTelegram,
  downloadBackup,
  getTelegramStatus,
  regenerateTelegramCode,
  removeTelegramChat,
  saveTelegramSettings,
  sendTelegramNow,
  sendTelegramTest,
  type TelegramChat,
  type TelegramNotificationKind,
  type TelegramStatus,
} from '../lib/db'
import { useAuth } from '../context/AuthContext'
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
    month,
    saveSettings,
    importData,
    clearAllShifts,
  } = useApp()
  const { modal, message, notification } = AntApp.useApp()
  const { username, logout } = useAuth()
  const { mode, setMode } = useThemeMode()
  const [form] = Form.useForm<SettingsFormValues>()
  const [passwordForm] = Form.useForm<{ currentPassword: string; newPassword: string; confirmPassword: string }>()
  const currency = Form.useWatch('currency', form) || '₫'
  const overtimeEnabled = Form.useWatch('overtimeEnabled', form) ?? settings.overtimeEnabled
  const standardHours = Form.useWatch('standardHoursPerDay', form) ?? settings.standardHoursPerDay
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md

  const [deleteOpen, setDeleteOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [templatesOpen, setTemplatesOpen] = useState(false)

  const [telegram, setTelegram] = useState<TelegramStatus | null>(null)
  const [telegramLoading, setTelegramLoading] = useState(true)
  const [telegramSaving, setTelegramSaving] = useState(false)
  const [telegramSending, setTelegramSending] = useState<string | null>(null)
  const [telegramToken, setTelegramToken] = useState('')
  const [telegramTime, setTelegramTime] = useState('23:59')
  const [telegramEnabled, setTelegramEnabled] = useState(true)

  const loadTelegram = useCallback(
    async (options: { quiet?: boolean; syncForm?: boolean } = {}) => {
      try {
        const next = await getTelegramStatus()
        setTelegram(next)
        if (options.syncForm) {
          setTelegramTime(next.notifyTime)
          setTelegramEnabled(next.enabled)
        }
      } catch (error) {
        if (!options.quiet) {
          message.error(
            error instanceof Error ? error.message : 'Không tải được cài đặt Telegram',
          )
        }
      } finally {
        setTelegramLoading(false)
      }
    },
    [message],
  )

  useEffect(() => {
    void loadTelegram({ quiet: true, syncForm: true })
  }, [loadTelegram])

  useEffect(() => {
    if (!telegram?.configured) return
    const timer = window.setInterval(() => {
      void loadTelegram({ quiet: true })
    }, 6000)
    return () => window.clearInterval(timer)
  }, [loadTelegram, telegram?.configured])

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

  const handlePasswordChange = async (values: { currentPassword: string; newPassword: string }) => {
    try {
      await changePassword(values.currentPassword, values.newPassword)
      passwordForm.resetFields()
      message.success('Đã đổi mật khẩu')
    } catch (error) { message.error(error instanceof Error ? error.message : 'Không đổi được mật khẩu') }
  }

  const handleLogout = () => {
    modal.confirm({
      title: 'Đăng xuất khỏi thiết bị này?',
      content: 'Lần mở ứng dụng sau sẽ cần đăng nhập lại.',
      okText: 'Đăng xuất', cancelText: 'Ở lại', okButtonProps: { danger: true },
      onOk: () => logout(),
    })
  }

  const handleBackup = async () => {
    try {
      const blob = await downloadBackup()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `sao-luu-chamcong-${dayjs().format('YYYY-MM-DD')}.json`
      link.click()
      URL.revokeObjectURL(url)
      message.success(`Đã tải file sao lưu (${shifts.length} ca, ${templates.length} mẫu)`)
    } catch (error) { message.error(error instanceof Error ? error.message : 'Không tạo được sao lưu') }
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

  const handleTelegramSave = async () => {
    const time = telegramTime.trim()
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      message.error('Giờ thông báo cần có dạng HH:mm, ví dụ 23:59')
      return
    }
    setTelegramSaving(true)
    try {
      const next = await saveTelegramSettings({
        botToken: telegramToken.trim() || undefined,
        enabled: telegramEnabled,
        notifyTime: time,
      })
      setTelegram(next)
      setTelegramTime(next.notifyTime)
      setTelegramEnabled(next.enabled)
      setTelegramToken('')
      message.success(
        next.botUsername
          ? `Đã kết nối bot @${next.botUsername}`
          : 'Đã lưu cài đặt Telegram',
      )
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không lưu được cài đặt Telegram')
    } finally {
      setTelegramSaving(false)
    }
  }

  const handleTelegramCopy = async () => {
    if (!telegram) return
    const copied = await copyTextToClipboard(`/start ${telegram.registrationCode}`)
    if (copied) message.success('Đã sao chép lệnh đăng ký')
    else message.error('Không sao chép được. Hãy chọn lệnh và sao chép thủ công.')
  }

  const handleTelegramRegenerate = () => {
    modal.confirm({
      title: 'Tạo mã đăng ký mới?',
      content: 'Mã cũ sẽ không dùng được nữa. Các tài khoản đã đăng ký vẫn được giữ nguyên.',
      okText: 'Tạo mã mới',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          const next = await regenerateTelegramCode()
          setTelegram(next)
          message.success('Đã tạo mã đăng ký mới')
        } catch (error) {
          message.error(error instanceof Error ? error.message : 'Không tạo được mã mới')
        }
      },
    })
  }

  const handleTelegramRemoveChat = (chat: TelegramChat) => {
    modal.confirm({
      title: `Xóa ${chat.title}?`,
      content: 'Tài khoản này sẽ không nhận thông báo chấm công nữa.',
      okText: 'Xóa',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const next = await removeTelegramChat(chat.chatId)
          setTelegram(next)
          message.success('Đã xóa tài khoản Telegram')
        } catch (error) {
          message.error(error instanceof Error ? error.message : 'Không xóa được tài khoản')
        }
      },
    })
  }

  const notifyTelegramResult = (result: { sent: number; failed: number; errors: string[] }) => {
    if (result.sent > 0) {
      message.success(`Đã gửi tới ${result.sent} tài khoản Telegram`)
    }
    if (result.failed > 0) {
      notification.warning({
        message: `${result.failed} tài khoản không gửi được`,
        description: result.errors.join('\n'),
      })
    }
  }

  const handleTelegramTest = async (chat?: TelegramChat) => {
    setTelegramSending(chat ? `test-${chat.chatId}` : 'test')
    try {
      const result = await sendTelegramTest(chat?.chatId)
      notifyTelegramResult(result)
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không gửi được tin nhắn thử')
    } finally {
      setTelegramSending(null)
    }
  }

  const handleTelegramSendNow = async (kind: TelegramNotificationKind) => {
    setTelegramSending(kind)
    try {
      const result = await sendTelegramNow(kind, month)
      notifyTelegramResult(result)
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không gửi được thông báo')
    } finally {
      setTelegramSending(null)
    }
  }

  const handleTelegramClear = () => {
    modal.confirm({
      title: 'Xóa kết nối Telegram?',
      content:
        'Bot token và toàn bộ tài khoản đã đăng ký sẽ bị xóa. Thông báo chấm công hằng ngày sẽ dừng.',
      okText: 'Xóa kết nối',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const next = await clearTelegram()
          setTelegram(next)
          setTelegramToken('')
          setTelegramTime(next.notifyTime)
          setTelegramEnabled(next.enabled)
          message.success('Đã xóa kết nối Telegram')
        } catch (error) {
          message.error(error instanceof Error ? error.message : 'Không xóa được kết nối')
        }
      },
    })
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

      <Card
        title={<Space><LockOutlined />Tài khoản & bảo mật</Space>}
        style={{ marginTop: 16 }}
      >
        <Paragraph type="secondary">Đang đăng nhập: <Text strong>{username}</Text>. Thiết bị này sẽ được nhớ trong tối đa 10 năm, trừ khi bạn đăng xuất hoặc xóa cookie trình duyệt.</Paragraph>
        <Form form={passwordForm} layout="vertical" onFinish={handlePasswordChange}>
          <Row gutter={16}>
            <Col xs={24} md={8}><Form.Item name="currentPassword" label="Mật khẩu hiện tại" rules={[{ required: true, message: 'Nhập mật khẩu hiện tại' }]}><Input.Password autoComplete="current-password" /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="newPassword" label="Mật khẩu mới" rules={[{ required: true, min: 8, message: 'Mật khẩu cần ít nhất 8 ký tự' }]}><Input.Password autoComplete="new-password" /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="confirmPassword" label="Nhập lại mật khẩu" dependencies={['newPassword']} rules={[{ required: true, message: 'Nhập lại mật khẩu mới' }, ({ getFieldValue }) => ({ validator(_, value) { return !value || getFieldValue('newPassword') === value ? Promise.resolve() : Promise.reject(new Error('Mật khẩu nhập lại chưa khớp')) } })]}><Input.Password autoComplete="new-password" /></Form.Item></Col>
          </Row>
          <Space wrap><Button htmlType="submit" icon={<LockOutlined />}>Đổi mật khẩu</Button><Button danger icon={<LogoutOutlined />} onClick={handleLogout}>Đăng xuất khỏi thiết bị này</Button></Space>
        </Form>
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
            <SendOutlined />
            Bot Telegram
          </Space>
        }
        extra={
          <Tag
            bordered={false}
            color={
              telegram?.configured
                ? telegram.enabled
                  ? 'green'
                  : 'orange'
                : 'default'
            }
          >
            {telegram?.configured
              ? telegram.enabled
                ? 'Đang nhận thông báo'
                : 'Đã tắt thông báo'
              : 'Chưa kết nối'}
          </Tag>
        }
        style={{ marginTop: 16 }}
      >
        {telegramLoading ? (
          <Text type="secondary">Đang tải cài đặt Telegram…</Text>
        ) : (
          <Space direction="vertical" size={14} style={{ width: '100%' }}>
            <Paragraph type="secondary" style={{ margin: 0 }}>
              Nhận bảng công và bảng lương qua Telegram. Bot gửi thông báo chấm công
              tự động vào cuối ngày và hỗ trợ các lệnh tra cứu trong chat.
            </Paragraph>

            <Row gutter={[12, 12]}>
              <Col xs={24} md={12}>
                <Text strong>Bot token</Text>
                <Input.Password
                  value={telegramToken}
                  onChange={(event) => setTelegramToken(event.target.value)}
                  placeholder={
                    telegram?.configured
                      ? `Đã lưu ${telegram.tokenHint} — nhập token mới để thay`
                      : 'VD: 123456789:AA...'
                  }
                  autoComplete="off"
                  style={{ marginTop: 6 }}
                />
                <Text type="secondary" className="settings-hint">
                  Tạo bot với <Text strong>@BotFather</Text> trong Telegram rồi dán token
                  vào đây. Token chỉ được lưu trên máy chủ.
                </Text>
              </Col>
              <Col xs={12} md={6}>
                <Text strong>Giờ thông báo</Text>
                <Input
                  value={telegramTime}
                  onChange={(event) => setTelegramTime(event.target.value)}
                  placeholder="23:59"
                  maxLength={5}
                  style={{ marginTop: 6 }}
                />
                <Text type="secondary" className="settings-hint">
                  HH:mm theo giờ máy chủ.
                </Text>
              </Col>
              <Col xs={12} md={6}>
                <Text strong>Thông báo hằng ngày</Text>
                <div style={{ marginTop: 6 }}>
                  <Switch
                    checked={telegramEnabled}
                    onChange={setTelegramEnabled}
                    checkedChildren="Bật"
                    unCheckedChildren="Tắt"
                  />
                </div>
                <Text type="secondary" className="settings-hint">
                  Tắt vẫn dùng được lệnh trong chat.
                </Text>
              </Col>
            </Row>

            <Space wrap>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                loading={telegramSaving}
                onClick={() => void handleTelegramSave()}
              >
                Lưu &amp; kết nối
              </Button>
              <Button
                icon={<SyncOutlined />}
                onClick={() => void loadTelegram({ quiet: false, syncForm: true })}
              >
                Làm mới
              </Button>
              {telegram?.configured && (
                <Button danger icon={<DisconnectOutlined />} onClick={handleTelegramClear}>
                  Xóa kết nối
                </Button>
              )}
            </Space>

            {telegram?.lastError && (
              <Alert
                type="warning"
                showIcon
                message="Bot đang gặp lỗi"
                description={telegram.lastError}
              />
            )}

            {telegram?.configured && telegram.botUsername && (
              <>
                <Divider style={{ margin: '4px 0' }} />
                <Alert
                  type="success"
                  showIcon
                  message={`Bot @${telegram.botUsername} đã sẵn sàng`}
                  description={
                    <Space direction="vertical" size={8} style={{ width: '100%' }}>
                      <Text>
                        1. Mở Telegram và nhắn cho bot{' '}
                        <Text strong>@{telegram.botUsername}</Text>.
                      </Text>
                      <Text>2. Gửi lệnh đăng ký (có thể sao chép):</Text>
                      <Space wrap>
                        <Text code>/start {telegram.registrationCode}</Text>
                        <Button
                          size="small"
                          icon={<CopyOutlined />}
                          onClick={() => void handleTelegramCopy()}
                        >
                          Sao chép lệnh
                        </Button>
                        <Button
                          size="small"
                          type="link"
                          icon={<LinkOutlined />}
                          href={`https://t.me/${telegram.botUsername}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Mở Telegram
                        </Button>
                      </Space>
                      <Text type="secondary" className="settings-hint">
                        Mã đăng ký giúp tránh người lạ nhận dữ liệu chấm công. Tạo mã mới
                        nếu mã cũ bị lộ.
                      </Text>
                      <Button
                        size="small"
                        icon={<ReloadOutlined />}
                        onClick={handleTelegramRegenerate}
                      >
                        Tạo mã đăng ký mới
                      </Button>
                    </Space>
                  }
                />
              </>
            )}

            {telegram?.configured && (
              <>
                <div>
                  <Space
                    style={{ width: '100%', justifyContent: 'space-between' }}
                    wrap
                  >
                    <Text strong>Các tài khoản đã đăng ký</Text>
                    <Text type="secondary">{telegram.chats.length} tài khoản</Text>
                  </Space>
                  <List
                    size="small"
                    dataSource={telegram.chats}
                    locale={{
                      emptyText:
                        'Chưa có tài khoản nào. Làm theo hướng dẫn ở trên để đăng ký.',
                    }}
                    renderItem={(chat) => (
                      <List.Item
                        actions={[
                          <Button
                            key="test"
                            size="small"
                            loading={telegramSending === `test-${chat.chatId}`}
                            onClick={() => void handleTelegramTest(chat)}
                          >
                            Gửi thử
                          </Button>,
                          <Button
                            key="remove"
                            size="small"
                            danger
                            type="text"
                            icon={<DeleteOutlined />}
                            onClick={() => handleTelegramRemoveChat(chat)}
                          />,
                        ]}
                      >
                        <List.Item.Meta
                          title={chat.title}
                          description={[
                            chat.username ? `@${chat.username}` : 'Telegram',
                            dayjs(chat.registeredAt).format('DD/MM/YYYY HH:mm'),
                          ].join(' · ')}
                        />
                      </List.Item>
                    )}
                  />
                </div>

                <Space wrap>
                  <Button
                    icon={<BellOutlined />}
                    loading={telegramSending === 'test'}
                    onClick={() => void handleTelegramTest()}
                  >
                    Gửi thử tất cả
                  </Button>
                  <Button
                    loading={telegramSending === 'today'}
                    onClick={() => void handleTelegramSendNow('today')}
                  >
                    Gửi bảng công hôm nay
                  </Button>
                  <Button
                    loading={telegramSending === 'month'}
                    onClick={() => void handleTelegramSendNow('month')}
                  >
                    Gửi bảng công tháng
                  </Button>
                  <Button
                    loading={telegramSending === 'payroll'}
                    onClick={() => void handleTelegramSendNow('payroll')}
                  >
                    Gửi bảng lương
                  </Button>
                </Space>
              </>
            )}
          </Space>
        )}
      </Card>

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
