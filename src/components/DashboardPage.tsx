import {
  CalendarOutlined,
  ClockCircleOutlined,
  EditOutlined,
  PlusOutlined,
  RiseOutlined,
  ThunderboltOutlined,
  WalletOutlined,
} from '@ant-design/icons'
import {
  App as AntApp,
  Button,
  Card,
  Col,
  Empty,
  List,
  Row,
  Space,
  Statistic,
  Tag,
  Typography,
} from 'antd'
import dayjs from 'dayjs'
import { useMemo } from 'react'
import { useApp } from '../context/AppContext'
import { computePeriod, SHIFT_TYPES, shiftTypeMeta } from '../lib/calc'
import { createSampleShifts } from '../lib/sample'
import {
  formatDate,
  formatDuration,
  formatHours,
  formatMoney,
  monthLabel,
  weekday,
} from '../lib/format'
import type { ShiftType } from '../types'
import BarChart, { type BarDatum } from './BarChart'
import ShiftTypeChart, { type TypeDatum } from './ShiftTypeChart'

const { Text, Title } = Typography

const iconStyle = (color: string) => ({
  color,
  background: `${color}14`,
  borderRadius: 10,
  padding: 8,
  fontSize: 18,
})

export default function DashboardPage() {
  const { shifts, settings, month, openShiftDrawer, importData } = useApp()
  const { modal, message } = AntApp.useApp()

  const monthShifts = useMemo(
    () => shifts.filter((shift) => shift.date.startsWith(month)),
    [shifts, month],
  )
  const summary = useMemo(() => computePeriod(monthShifts, settings), [monthShifts, settings])

  const startOfMonth = useMemo(() => dayjs(`${month}-01`), [month])
  const daysInMonth = startOfMonth.daysInMonth()
  const dayMap = useMemo(
    () => new Map(summary.days.map((day) => [day.date, day])),
    [summary.days],
  )

  const barData: BarDatum[] = useMemo(
    () =>
      Array.from({ length: daysInMonth }, (_, index) => {
        const day = index + 1
        const key = startOfMonth.date(day).format('YYYY-MM-DD')
        const result = dayMap.get(key)
        return {
          key,
          label: String(day),
          fullLabel: `${weekday(key)}, ${formatDate(key)}`,
          normalMinutes: result?.normalMinutes ?? 0,
          overtimeMinutes: result?.overtimeMinutes ?? 0,
        }
      }),
    [dayMap, daysInMonth, startOfMonth],
  )

  const typeData: TypeDatum[] = useMemo(() => {
    const totals: Record<ShiftType, number> = {
      morning: 0,
      afternoon: 0,
      evening: 0,
      night: 0,
      office: 0,
      custom: 0,
    }
    for (const day of summary.days) {
      for (const item of day.shifts) {
        totals[item.shift.type] += item.workedMinutes
      }
    }
    return SHIFT_TYPES.map((type) => ({ type: type.value, minutes: totals[type.value] }))
  }, [summary.days])

  const recent = useMemo(
    () =>
      summary.days
        .flatMap((day) => day.shifts)
        .sort(
          (a, b) =>
            b.shift.date.localeCompare(a.shift.date) || b.shift.start.localeCompare(a.shift.start),
        )
        .slice(0, 6),
    [summary.days],
  )

  const addSample = () => {
    modal.confirm({
      title: 'Tạo dữ liệu mẫu?',
      content: `Thêm các ca làm mẫu cho ${monthLabel(month)} để trải nghiệm nhanh. Dữ liệu hiện có được giữ nguyên.`,
      okText: 'Tạo dữ liệu mẫu',
      cancelText: 'Hủy',
      onOk: async () => {
        const samples = createSampleShifts(month)
        const merged = [...shifts]
        const existing = new Set(shifts.map((shift) => `${shift.date}|${shift.start}|${shift.end}`))
        for (const shift of samples) {
          const key = `${shift.date}|${shift.start}|${shift.end}`
          if (!existing.has(key)) {
            existing.add(key)
            merged.push(shift)
          }
        }
        await importData(settings, merged)
        message.success('Đã tạo dữ liệu mẫu')
      },
    })
  }

  return (
    <div className="page dashboard-page">
      <div className="page-heading">
        <div>
          <Title level={3} className="page-title">
            Tổng quan {monthLabel(month)}
          </Title>
          <Text type="secondary">
            {settings.employeeName
              ? `Xin chào ${settings.employeeName}, đây là thu nhập của bạn.`
              : 'Theo dõi giờ làm, tăng ca và thu nhập trong tháng.'}
          </Text>
        </div>
        <Space wrap>
          <Button icon={<PlusOutlined />} onClick={() => openShiftDrawer(dayjs().format('YYYY-MM-DD'))}>
            Thêm ca
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]} className="stat-grid">
        <Col xs={12} lg={6}>
          <Card className="stat-card">
            <Statistic
              title="Thu nhập tháng"
              value={summary.totalWage}
              formatter={(value) => formatMoney(Number(value), settings.currency)}
              prefix={<WalletOutlined style={iconStyle('#4f46e5')} />}
            />
            <div className="stat-foot">
              <span>Lương ca {formatMoney(summary.basePay + summary.overtimePay, settings.currency)}</span>
            </div>
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card className="stat-card">
            <Statistic
              title="Tổng giờ làm"
              value={summary.workedMinutes}
              formatter={(value) => formatHours(Number(value))}
              prefix={<ClockCircleOutlined style={iconStyle('#0ea5e9')} />}
            />
            <div className="stat-foot">
              <span>{summary.shiftCount} ca</span>
              <span>{formatDuration(summary.workedMinutes)}</span>
            </div>
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card className="stat-card">
            <Statistic
              title="Ngày công"
              value={summary.workdays}
              suffix="ngày"
              prefix={<CalendarOutlined style={iconStyle('#16a34a')} />}
            />
            <div className="stat-foot">
              <span>
                TB {formatMoney(summary.workdays ? summary.totalWage / summary.workdays : 0, settings.currency)}/ngày
              </span>
            </div>
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card className="stat-card">
            <Statistic
              title="Giờ tăng ca"
              value={summary.overtimeMinutes}
              formatter={(value) => formatHours(Number(value))}
              prefix={<ThunderboltOutlined style={iconStyle('#f59e0b')} />}
            />
            <div className="stat-foot">
              <span>
                {settings.overtimeEnabled === false
                  ? 'Tăng ca đang tắt'
                  : `Hệ số ×${settings.overtimeMultiplier}`}
              </span>
              <span>{formatMoney(summary.overtimePay, settings.currency)}</span>
            </div>
          </Card>
        </Col>
      </Row>

      {monthShifts.length === 0 ? (
        <Card className="empty-card">
          <Empty
            description={
              <Space direction="vertical" size={2}>
                <Text strong>Chưa có ca làm trong {monthLabel(month)}</Text>
                <Text type="secondary">Thêm ca đầu tiên hoặc dùng dữ liệu mẫu để xem thử.</Text>
              </Space>
            }
          >
            <Space wrap>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => openShiftDrawer(dayjs().format('YYYY-MM-DD'))}
              >
                Thêm ca đầu tiên
              </Button>
              <Button onClick={addSample}>Dùng dữ liệu mẫu</Button>
            </Space>
          </Empty>
        </Card>
      ) : (
        <>
          <Row gutter={[16, 16]}>
            <Col xs={24} xl={16}>
              <Card
                title="Giờ làm theo ngày"
                extra={<Text type="secondary">Đơn vị: giờ</Text>}
                className="chart-card"
              >
                <BarChart data={barData} />
              </Card>
            </Col>
            <Col xs={24} xl={8}>
              <Card title="Cơ cấu ca làm" className="chart-card">
                <ShiftTypeChart data={typeData} />
              </Card>
            </Col>
          </Row>

          <Card
            title="Ca làm gần đây"
            extra={
              <Button type="link" onClick={() => openShiftDrawer(dayjs().format('YYYY-MM-DD'))}>
                Thêm ca
              </Button>
            }
          >
            <List
              dataSource={recent}
              locale={{ emptyText: 'Chưa có ca làm' }}
              renderItem={(item) => {
                const meta = shiftTypeMeta(item.shift.type)
                return (
                  <List.Item
                    className="recent-item"
                    actions={[
                      <Button
                        key="edit"
                        type="text"
                        icon={<EditOutlined />}
                        aria-label="Sửa ca"
                        onClick={() => openShiftDrawer(item.shift.date, item.shift)}
                      />,
                    ]}
                  >
                    <List.Item.Meta
                      avatar={
                        <div
                          className="shift-avatar"
                          style={{ background: `${meta.color}18`, color: meta.color }}
                        >
                          {item.shift.start}
                        </div>
                      }
                      title={
                        <Space size={6} wrap>
                          <Text strong>{item.shift.name || meta.label}</Text>
                          <Tag color={meta.color} bordered={false}>
                            {meta.label}
                          </Tag>
                          <Text type="secondary" className="recent-date">
                            {weekday(item.shift.date)}, {formatDate(item.shift.date)}
                          </Text>
                        </Space>
                      }
                      description={
                        <Text type="secondary">
                          {item.shift.start} – {item.shift.end} · {formatDuration(item.workedMinutes)}
                          {item.overtimeMinutes > 0
                            ? ` · TC ${formatDuration(item.overtimeMinutes)}`
                            : ''}
                        </Text>
                      }
                    />
                    <Text strong className="recent-wage">
                      {formatMoney(item.wage, settings.currency)}
                    </Text>
                  </List.Item>
                )
              }}
            />
          </Card>
        </>
      )}

      <div className="page-footnote">
        <RiseOutlined />{' '}
        {settings.overtimeEnabled === false
          ? 'Tính tăng ca đang tắt — toàn bộ giờ trả lương thường'
          : `${settings.standardHoursPerDay}h/ngày là mốc tính tăng ca`}{' '}
        · {settings.rounding === 'none' ? 'Không làm tròn giờ' : 'Có làm tròn giờ'}
      </div>
    </div>
  )
}
