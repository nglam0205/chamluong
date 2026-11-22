import { CopyOutlined, MessageOutlined } from '@ant-design/icons'
import {
  App as AntApp,
  Button,
  Input,
  Modal,
  Space,
  Typography,
} from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import { buildAttendanceText } from '../lib/attendanceText'
import { copyTextToClipboard } from '../lib/clipboard'
import { monthLabel } from '../lib/format'
import SmartMonthPicker from './SmartMonthPicker'

const { Text } = Typography

interface Props {
  open: boolean
  defaultMonth: string
  onClose: () => void
}

export default function AttendanceTextModal({ open, defaultMonth, onClose }: Props) {
  const { shifts, settings } = useApp()
  const { message } = AntApp.useApp()
  const [month, setMonth] = useState(defaultMonth)

  useEffect(() => {
    if (open) setMonth(defaultMonth)
  }, [defaultMonth, open])

  const text = useMemo(
    () => buildAttendanceText(shifts, settings, month),
    [month, settings, shifts],
  )

  const handleCopy = async () => {
    const copied = await copyTextToClipboard(text)
    if (copied) {
      message.success('Đã sao chép bảng công')
    } else {
      message.error('Không sao chép được. Hãy chọn nội dung và sao chép thủ công.')
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={580}
      forceRender
      title={
        <Space>
          <MessageOutlined />
          Bảng công dạng tin nhắn
        </Space>
      }
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <div className="message-controls">
          <SmartMonthPicker value={month} onChange={setMonth} compact />
          <Button type="primary" icon={<CopyOutlined />} onClick={() => void handleCopy()}>
            Sao chép
          </Button>
        </div>

        <Text type="secondary">
          {monthLabel(month)} · định dạng gọn để gửi Zalo, Messenger. Chỉ hiển thị ngày có đi làm.
        </Text>

        <Input.TextArea
          className="message-preview"
          value={text}
          readOnly
          autoSize={{ minRows: 9, maxRows: 18 }}
        />

        <Text type="secondary" className="message-hint">
          Mẹo: nhấn Sao chép rồi dán trực tiếp vào cuộc trò chuyện.
        </Text>
      </Space>
    </Modal>
  )
}
