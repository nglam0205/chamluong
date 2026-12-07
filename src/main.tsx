import React from 'react'
import ReactDOM from 'react-dom/client'
import { App as AntApp, ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import dayjs from 'dayjs'
import 'dayjs/locale/vi'
import './styles.css'
// Tailwind utilities cho lớp UI payroll mới (không kèm preflight -> không phá antd).
import './features/payroll/khungs/khungs.css'
import App from './App'
import { AppProvider } from './context/AppContext'
import { ThemeProvider, useThemeMode } from './context/ThemeContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import LoginPage from './components/LoginPage'
import { getThemeConfig } from './theme'

dayjs.locale('vi')

function Root() {
  const { resolvedTheme } = useThemeMode()
  const { authenticated } = useAuth()

  return (
    <ConfigProvider locale={viVN} theme={getThemeConfig(resolvedTheme)}>
      <AntApp>
        {authenticated ? <AppProvider><App /></AppProvider> : <LoginPage />}
      </AntApp>
    </ConfigProvider>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <AuthProvider><Root /></AuthProvider>
    </ThemeProvider>
  </React.StrictMode>,
)
