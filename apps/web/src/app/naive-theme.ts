import type { GlobalThemeOverrides } from 'naive-ui'

/** Figma 设计稿对齐主题 — 同步 style.css 令牌 */
export const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#354F3B',
    primaryColorHover: '#4A634F',
    primaryColorPressed: '#263D2C',
    primaryColorSuppl: '#354F3B',
    bodyColor: '#FBFAF6',
    cardColor: '#FFFFFF',
    borderColor: '#DDD8CC',
    textColorBase: '#24231F',
    textColor1: '#24231F',
    textColor2: '#6B6A63',
    textColor3: '#757575',
    borderRadius: '8px',
  },
  Button: {
    borderRadiusMedium: '8px',
  },
  Card: {
    borderRadius: '10px',
    borderColor: '#E2DDD2',
  },
  Tag: {
    borderRadius: '999px',
  },
  Input: {
    borderRadius: '8px',
    borderFocus: '#354F3B',
  },
}
