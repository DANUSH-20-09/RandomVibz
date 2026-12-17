/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        cement: {
          DEFAULT: '#E5E5E3',
          50: '#F8F8F6',
          100: '#F4F1EB',
          200: '#E5E5E3',
          300: '#E4E4E2',
          400: '#D2D1CE',
          500: '#B5B4B0',
        },
        cream: {
          DEFAULT: '#F4F1EB',
          50: '#FAF9F6',
          100: '#F4F1EB',
          200: '#EBE5D9',
          300: '#DFD6C5',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          secondary: '#F8F8F6',
          muted: '#F4F1EB',
        },
        ink: {
          DEFAULT: '#252525',
          secondary: '#777777',
          muted: '#9A9A96',
          subtle: '#B5B5B0',
        },
        border: {
          DEFAULT: '#E4E4E2',
          strong: '#CFCECA',
        },
        accent: {
          DEFAULT: '#8B75D7',
          50: '#F5F3FC',
          100: '#ECE7FA',
          200: '#DCD3F5',
          300: '#C2B3ED',
          400: '#A592E3',
          500: '#8B75D7',
          600: '#745BC4',
          700: '#5F47A6',
          800: '#4D3B86',
          900: '#3E316A',
        },
        primary: {
          50: '#F5F3FC',
          100: '#ECE7FA',
          200: '#DCD3F5',
          300: '#C2B3ED',
          400: '#A592E3',
          500: '#8B75D7',
          600: '#745BC4',
          700: '#5F47A6',
          800: '#4D3B86',
          900: '#3E316A',
          950: '#2A2049',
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
          '0 4px 16px -2px rgba(37, 37, 37, 0.06), 0 1px 3px rgba(37, 37, 37, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.85)',
        glass:
          '0 12px 36px -8px rgba(37, 37, 37, 0.09), 0 2px 8px rgba(37, 37, 37, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.92)',
        'glass-lg':
          '0 24px 60px -12px rgba(37, 37, 37, 0.13), 0 6px 20px -4px rgba(139, 117, 215, 0.1), inset 0 1.5px 0 rgba(255, 255, 255, 0.95)',
        'glass-hover':
          '0 20px 48px -10px rgba(37, 37, 37, 0.12), 0 4px 18px -2px rgba(139, 117, 215, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.96)',
        'accent-soft':
          '0 10px 28px -6px rgba(139, 117, 215, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
        card:
          '0 12px 36px -8px rgba(37, 37, 37, 0.09), 0 2px 8px rgba(37, 37, 37, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.92)',
        'card-hover':
          '0 20px 48px -10px rgba(37, 37, 37, 0.12), 0 4px 18px -2px rgba(139, 117, 215, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.96)',
      },
      animation: {
        'float-slow': 'float-slow 7s ease-in-out infinite',
        'float': 'float-slow 5s ease-in-out infinite',
        'pulse-soft': 'pulse-soft 3s ease-in-out infinite',
        'orbit': 'orbit 14s linear infinite',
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
          'radial-gradient(1100px circle at 12% 8%, rgba(244, 241, 235, 0.92), transparent 58%), radial-gradient(900px circle at 88% 18%, rgba(139, 117, 215, 0.11), transparent 52%), radial-gradient(950px circle at 50% 95%, rgba(255, 255, 255, 0.55), transparent 60%)',
        'glass-sheen':
          'linear-gradient(135deg, rgba(255, 255, 255, 0.85) 0%, rgba(255, 255, 255, 0.56) 55%, rgba(244, 241, 235, 0.68) 100%)',
      },
    },
  },
  plugins: [],
};
