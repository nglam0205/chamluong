import React from 'react'
import ReactDOM from 'react-dom/client'
import { App as AntApp, ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import dayjs from 'dayjs'
import 'dayjs/locale/vi'
import './styles.css'
import App from './App'
import { AppProvider } from './context/AppContext'
import { ThemeProvider, useThemeMode } from './context/ThemeContext'
import { getThemeConfig } from './theme'

dayjs.locale('vi')

function Root() {
  const { resolvedTheme } = useThemeMode()

  return (
    <ConfigProvider locale={viVN} theme={getThemeConfig(resolvedTheme)}>
      <AntApp>
        <AppProvider>
          <App />
        </AppProvider>
      </AntApp>
    </ConfigProvider>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <Root />
    </ThemeProvider>
  </React.StrictMode>,
)
