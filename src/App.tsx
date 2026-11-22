import {
  CalendarOutlined,
  DashboardOutlined,
  HistoryOutlined,
  LeftOutlined,
  PlusOutlined,
  RightOutlined,
  SettingOutlined,
  ClockCircleFilled,
} from '@ant-design/icons'
import { Alert, Button, Grid, Layout, Spin, Tabs, Typography } from 'antd'

import dayjs from 'dayjs'
import { useState } from 'react'
import { useApp } from './context/AppContext'
import { MONTH_FORMAT } from './lib/format'
import DashboardPage from './components/DashboardPage'
import AttendancePage from './components/AttendancePage'
import HistoryPage from './components/HistoryPage'
import SettingsPage from './components/SettingsPage'
import ShiftDrawer from './components/ShiftDrawer'
import SmartMonthPicker from './components/SmartMonthPicker'
import ThemeToggle from './components/ThemeToggle'

const { Header, Content } = Layout
const { Title, Text } = Typography
const { useBreakpoint } = Grid

const TAB_ITEMS = [
  {
    key: 'dashboard',
    label: 'Tổng quan',
    icon: <DashboardOutlined />,
    children: <DashboardPage />,
  },
  {
    key: 'attendance',
    label: 'Chấm công',
    icon: <CalendarOutlined />,
    children: <AttendancePage />,
  },
  {
    key: 'history',
    label: 'Lịch sử',
    icon: <HistoryOutlined />,
    children: <HistoryPage />,
  },
  {
    key: 'settings',
    label: 'Cài đặt',
    icon: <SettingOutlined />,
    children: <SettingsPage />,
  },
]

function MonthNav() {
  const { month, setMonth } = useApp()
  const value = dayjs(`${month}-01`)

  const move = (offset: number) => setMonth(value.add(offset, 'month').format(MONTH_FORMAT))

  return (
    <div className="month-nav">
      <Button
        icon={<LeftOutlined />}
        aria-label="Tháng trước"
        onClick={() => move(-1)}
      />
      <SmartMonthPicker
        value={month}
        onChange={setMonth}
        compact
      />
      <Button
        icon={<RightOutlined />}
        aria-label="Tháng sau"
        onClick={() => move(1)}
      />
    </div>
  )
}

export default function App() {
  const { loading, loadError, openShiftDrawer } = useApp()
  const screens = useBreakpoint()
  const isMobile = !screens.md
  const [tab, setTab] = useState('dashboard')

  if (loading) {
    return (
      <div className="splash">
        <Spin size="large" />
        <Text type="secondary">Đang tải dữ liệu chấm công…</Text>
      </div>
    )
  }

  return (
    <Layout className="app-shell">
      <Header className="app-header">
        <div className="brand">
          <span className="brand-logo">
            <ClockCircleFilled />
          </span>
          <div className="brand-text">
            <Title level={4} className="brand-title">
              Chấm công
            </Title>
            <Text type="secondary" className="brand-subtitle">
              Quản lý ca làm &amp; tính lương
            </Text>
          </div>
        </div>

        <div className="header-actions">
          <MonthNav />
          <ThemeToggle />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            aria-label="Thêm ca"
            onClick={() => openShiftDrawer(dayjs().format('YYYY-MM-DD'))}
          >
            {isMobile ? null : 'Thêm ca'}
          </Button>
        </div>
      </Header>

      <Content className="app-content">
        {loadError && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
            message="Không tải được dữ liệu"
            description={loadError}
          />
        )}
        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={TAB_ITEMS}
          tabPosition={isMobile ? 'bottom' : 'top'}
          className="main-tabs"
          animated={{ inkBar: true, tabPane: false }}
          destroyOnHidden={false}
        />
      </Content>

      <ShiftDrawer />
    </Layout>
  )
}
