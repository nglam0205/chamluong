import { MoonOutlined, SunOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { useThemeMode } from '../context/ThemeContext'

export default function ThemeToggle() {
  const { resolvedTheme, toggleTheme } = useThemeMode()
  const isDark = resolvedTheme === 'dark'
  const label = isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'

  return (
    <Button
      type="text"
      className="theme-toggle"
      icon={isDark ? <SunOutlined /> : <MoonOutlined />}
      title={label}
      aria-label={label}
      onClick={toggleTheme}
      data-resolved-theme={resolvedTheme}
    />
  )
}
