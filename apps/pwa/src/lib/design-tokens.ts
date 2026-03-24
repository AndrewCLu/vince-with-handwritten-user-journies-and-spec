export const colors = {
  primary: '#2563eb',
  primaryHover: '#1d4ed8',
  primary50: '#eff6ff',
  primary100: '#dbeafe',
  primary600: '#2563eb',
  primary700: '#1d4ed8',
  background: '#f8fafc',
  card: '#ffffff',
  sidebar: '#f1f5f9',
  textPrimary: '#0f172a',
  textSecondary: '#64748b',
  border: '#e2e8f0',
  accent: '#f59e0b',
  success: '#10b981',
  danger: '#ef4444',
} as const;

export const spacing = {
  tabBarHeight: '76px',
  safeAreaBottom: 'env(safe-area-inset-bottom, 0px)',
  pageHorizontalPadding: '16px',
  pageVerticalPadding: '16px',
  touchTargetMin: '44px',
} as const;

export const fonts = {
  sans: "'Inter', system-ui, sans-serif",
} as const;
