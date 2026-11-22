import { theme as antdTheme, type ThemeConfig } from 'antd'

export type ResolvedTheme = 'light' | 'dark'

const sharedToken: ThemeConfig['token'] = {
  colorPrimary: '#4f46e5',
  colorInfo: '#4f46e5',
  colorSuccess: '#16a34a',
  colorWarning: '#f59e0b',
  colorError: '#ef4444',
  borderRadius: 10,
  borderRadiusLG: 16,
  controlHeight: 40,
  fontFamily:
    "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
}

export function getThemeConfig(mode: ResolvedTheme): ThemeConfig {
  const dark = mode === 'dark'

  return {
    algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      ...sharedToken,
      colorPrimary: dark ? '#818cf8' : '#4f46e5',
      colorInfo: dark ? '#818cf8' : '#4f46e5',
      colorBgLayout: dark ? '#0d0f15' : '#f4f5fb',
      colorBgContainer: dark ? '#171a23' : '#ffffff',
      colorBgElevated: dark ? '#1d2130' : '#ffffff',
      colorTextBase: dark ? '#e7e9f0' : '#111827',
      colorText: dark ? '#e7e9f0' : '#111827',
      colorTextSecondary: dark ? '#a7aec0' : '#6b7280',
      colorTextTertiary: dark ? '#7f879a' : '#94a3b8',
      colorBorder: dark ? '#33394a' : '#d9d9d9',
      colorBorderSecondary: dark ? '#272c3a' : '#edf0f7',
    },
    components: {
      Layout: {
        headerBg: dark ? 'rgba(20, 23, 32, 0.96)' : 'rgba(255, 255, 255, 0.92)',
        bodyBg: dark ? '#0d0f15' : '#f4f5fb',
      },
      Card: {
        borderRadiusLG: 16,
        paddingLG: 20,
      },
      Tabs: {
        horizontalItemGutter: 8,
        inkBarColor: dark ? '#818cf8' : '#4f46e5',
        itemSelectedColor: dark ? '#a5b4fc' : '#4f46e5',
      },
      Table: {
        headerBg: dark ? '#1d2130' : '#f8fafc',
        headerColor: dark ? '#c3c9d8' : '#475569',
        rowHoverBg: dark ? '#1c2130' : '#f8fafc',
      },
      Button: {
        controlHeight: 38,
        primaryShadow: dark
          ? '0 6px 16px rgba(0, 0, 0, 0.24)'
          : '0 6px 16px rgba(79, 70, 229, 0.18)',
      },
      Statistic: {
        contentFontSize: 24,
      },
      Segmented: {
        itemSelectedBg: dark ? '#2a3044' : '#ffffff',
      },
    },
  }
}
