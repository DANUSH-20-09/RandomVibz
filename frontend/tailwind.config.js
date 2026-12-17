/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        cement: {
          DEFAULT: '#E5E5E3',
          50: '#F8F7F3',
          100: '#F8F7F3',
          200: '#E5E5E3',
          300: '#DDDCDA',
          400: '#CECDCA',
          500: '#B5B4B0',
        },
        cream: {
          DEFAULT: '#F8F7F3',
          50: '#FCFCFA',
          100: '#F8F7F3',
          200: '#F1EFE9',
          300: '#E7E4DC',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          secondary: '#F8F7F3',
          muted: '#F8F7F3',
        },
        ink: {
          DEFAULT: 'var(--rv-ink, #292929)',
          secondary: 'var(--rv-ink-secondary, #6B6B68)',
          muted: 'var(--rv-ink-muted, #8F8F8B)',
          subtle: 'var(--rv-ink-subtle, #B3B3AF)',
        },
        border: {
          DEFAULT: 'var(--rv-border, rgba(255, 255, 255, 0.72))',
          strong: 'var(--rv-border-strong, rgba(255, 255, 255, 0.88))',
          subtle: 'var(--rv-border-subtle, #E2E1DD)',
        },
        accent: {
          DEFAULT: '#8B79D9',
          50: '#F5F3FC',
          100: '#ECE8FA',
          200: '#DBD4F6',
          300: '#C2B6EF',
          400: '#A595E5',
          500: '#8B79D9',
          600: '#7663C9',
          700: '#604DB2',
          800: '#4E3E92',
          900: '#3E3272',
        },
        primary: {
          50: '#F5F3FC',
          100: '#ECE8FA',
          200: '#DBD4F6',
          300: '#C2B6EF',
          400: '#A595E5',
          500: '#8B79D9',
          600: '#7663C9',
          700: '#604DB2',
          800: '#4E3E92',
          900: '#3E3272',
          950: '#2A214D',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      boxShadow: {
        'glass-sm':
          '0 6px 18px -4px rgba(41, 41, 41, 0.06), 0 2px 6px rgba(41, 41, 41, 0.03), inset 0 1px 0 rgba(255, 255, 255, 0.92)',
        glass:
          '0 14px 36px -8px rgba(41, 41, 41, 0.09), 0 4px 12px rgba(41, 41, 41, 0.04), inset 0 1.5px 0 rgba(255, 255, 255, 0.94)',
        'glass-md':
          '0 18px 42px -10px rgba(41, 41, 41, 0.1), 0 5px 16px -3px rgba(139, 121, 217, 0.08), inset 0 1.5px 0 rgba(255, 255, 255, 0.94)',
        'glass-lg':
          '0 26px 64px -14px rgba(41, 41, 41, 0.13), 0 8px 24px -4px rgba(139, 121, 217, 0.12), inset 0 2px 0 rgba(255, 255, 255, 0.96)',
        'glass-hover':
          '0 22px 52px -10px rgba(41, 41, 41, 0.12), 0 6px 22px -2px rgba(139, 121, 217, 0.18), inset 0 1.5px 0 rgba(255, 255, 255, 0.98)',
        'accent-soft':
          '0 12px 30px -6px rgba(139, 121, 217, 0.4), 0 3px 10px -2px rgba(139, 121, 217, 0.24), inset 0 1.5px 0 rgba(255, 255, 255, 0.42)',
        card:
          '0 14px 36px -8px rgba(41, 41, 41, 0.09), 0 4px 12px rgba(41, 41, 41, 0.04), inset 0 1.5px 0 rgba(255, 255, 255, 0.94)',
        'card-hover':
          '0 22px 52px -10px rgba(41, 41, 41, 0.12), 0 6px 22px -2px rgba(139, 121, 217, 0.18), inset 0 1.5px 0 rgba(255, 255, 255, 0.98)',
      },
      animation: {
        'float-slow': 'float-slow 7s ease-in-out infinite',
        float: 'float-slow 5s ease-in-out infinite',
        'pulse-soft': 'pulse-soft 3s ease-in-out infinite',
        orbit: 'orbit 14s linear infinite',
        'spin-slow': 'spin 6s linear infinite',
        'slide-up': 'slide-up 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        'slide-down': 'slide-down 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        'fade-in': 'fade-in 0.22s ease-out',
      },
      keyframes: {
        'float-slow': {
          '0%, 100%': { transform: 'translate3d(0, 0px, 0)' },
          '50%': { transform: 'translate3d(0, -10px, 0)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '0.65', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.03)' },
        },
        orbit: {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-down': {
          '0%': { opacity: '0', transform: 'translateY(-10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      backgroundImage: {
        'studio-canvas':
          'radial-gradient(1100px circle at 10% 6%, rgba(248, 247, 243, 0.94), transparent 58%), radial-gradient(880px circle at 88% 16%, rgba(139, 121, 217, 0.11), transparent 52%), radial-gradient(960px circle at 50% 96%, rgba(255, 255, 255, 0.62), transparent 60%)',
        'glass-sheen':
          'linear-gradient(135deg, rgba(255, 255, 255, 0.86) 0%, rgba(255, 255, 255, 0.58) 55%, rgba(248, 247, 243, 0.72) 100%)',
      },
    },
  },
  plugins: [],
};
