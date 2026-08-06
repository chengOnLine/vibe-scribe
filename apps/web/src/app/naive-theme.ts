import type { GlobalThemeOverrides } from 'naive-ui'

/** 墨绿色主色主题覆写，保持纸张质感 */
export const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#1F4D3A',
    primaryColorHover: '#2C6249',
    primaryColorPressed: '#173B2C',
    primaryColorSuppl: '#2C6249',
    bodyColor: '#F7F5F0',
    cardColor: '#FFFFFF',
    borderColor: '#E5E1D8',
    textColorBase: '#2B2F2A',
    textColor1: '#2B2F2A',
    textColor2: '#6B7369',
    textColor3: '#9AA095',
    borderRadius: '8px',
  },
  Menu: {
    itemTextColor: '#4A5247',
    itemColorActive: '#E7F0EA',
    itemTextColorActive: '#1F4D3A',
    itemIconColorActive: '#1F4D3A',
  },
}
