/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        navy: {
          50: '#f4f6fa',
          100: '#e6eaf2',
          200: '#cbd3e3',
          300: '#a0aec8',
          400: '#6f81a6',
          500: '#4b5e86',
          600: '#364770',
          700: '#27355a',
          800: '#1a2543',
          900: '#0f1830',
          950: '#0a1124',
        },
        brand: {
          50: '#f5f3ff',
          100: '#ede9fe',
          200: '#ddd6fe',
          300: '#c4b5fd',
          400: '#a78bfa',
          500: '#8b5cf6',
          600: '#7c3aed',
          700: '#6d28d9',
          800: '#5b21b6',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(15,24,48,0.04), 0 1px 3px rgba(15,24,48,0.04)',
        pop: '0 10px 30px -8px rgba(15,24,48,0.18), 0 4px 10px -4px rgba(15,24,48,0.08)',
      },
    },
  },
  plugins: [],
};
