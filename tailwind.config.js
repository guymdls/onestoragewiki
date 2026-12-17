/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: 'var(--atlas-canvas)',
        surface: 'var(--atlas-surface)',
        elevated: 'var(--atlas-elevated)',
        border: 'var(--atlas-border)',
        ink: 'var(--atlas-ink)',
        muted: 'var(--atlas-muted)',
      },
    },
  },
  plugins: [],
};
