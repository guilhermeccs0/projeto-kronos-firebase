/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        brand: ['"Syne"', '"Plus Jakarta Sans"', 'sans-serif'],
      },
      colors: {
        navy: {
          50: '#EEF5FF',
          100: '#DAE9FF',
          200: '#BDD7FF',
          300: '#90BCFF',
          400: '#5B98FF',
          500: '#3574FC',
          600: '#1D52F1',
          700: '#163EDD',
          800: '#122E6B',
          900: '#0C214A',
          950: '#07142E',
        },
      },
      boxShadow: {
        soft: '0 4px 20px -2px rgba(12, 33, 74, 0.06), 0 2px 6px -1px rgba(12, 33, 74, 0.04)',
        card: '0 10px 30px -10px rgba(12, 33, 74, 0.12)',
      },
    },
  },
  plugins: [],
};
