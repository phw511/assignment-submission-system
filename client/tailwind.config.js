/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  // 关闭内置 .container 插件：本项目沿用自定义 .container（960px 居中容器），在 components 层实现
  corePlugins: { container: false },
  theme: {
    extend: {
      // 设计令牌与 styles.css 中 :root 的 CSS 变量一一对应
      colors: {
        primary: { DEFAULT: '#1565C0', dark: '#0D47A1', light: '#E3F2FD', hover: '#1976D2' },
        ink: { DEFAULT: '#1A1A2E', secondary: '#555555', muted: '#5F6368' },
        surface: { page: '#F0F2F5', alt: '#FAFBFC', card: '#FFFFFF' },
        line: { DEFAULT: '#E0E0E0', light: '#F0F0F0' },
        success: { DEFAULT: '#2E7D32', light: '#E8F5E9' },
        warning: { DEFAULT: '#A65D00', light: '#FFF8E1' },
        danger: { DEFAULT: '#C62828', light: '#FFEBEE' },
        info: { DEFAULT: '#0277BD', light: '#E1F5FE' },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Microsoft YaHei', '微软雅黑', 'sans-serif'],
        mono: ['Cascadia Code', 'Consolas', 'monospace'],
      },
      boxShadow: {
        sm: '0 1px 2px rgba(0, 0, 0, 0.06)',
        DEFAULT: '0 2px 8px rgba(0, 0, 0, 0.08)',
        md: '0 4px 12px rgba(0, 0, 0, 0.1)',
        lg: '0 8px 24px rgba(0, 0, 0, 0.12)',
      },
      borderRadius: { sm: '4px', DEFAULT: '8px', lg: '12px', xl: '16px', full: '999px' },
      spacing: { xs: '0.25rem', sm: '0.5rem', md: '1rem', lg: '1.5rem', xl: '2rem', '2xl': '3rem' },
      // 响应式断点：tab = 平板（>=768px），desk = 桌面（>=1024px）；默认样式面向手机（<=767px）
      screens: { tab: '768px', desk: '1024px' },
      transitionDuration: { DEFAULT: '200ms' },
      transitionTimingFunction: { DEFAULT: 'ease' },
    },
  },
  plugins: [],
};