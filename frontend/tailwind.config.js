/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Dark navy/black background with purple/pink neon accents
        primary: {
          50: '#fdf4ff',
          100: '#fae8ff',
          200: '#f5d0fe',
          300: '#f0abfc',
          400: '#e879f9',
          500: '#d946ef',
          600: '#c026d3',
          700: '#a21caf',
          800: '#86198f',
          900: '#701a75',
          950: '#4a044e',
        },
        neon: {
          purple: '#bb86fc',
          pink: '#ff6ec7',
          blue: '#03dac6',
        },
        dark: {
          50: '#1e1e24',
          100: '#1a1a20',
          200: '#16161c',
          300: '#121218',
          400: '#0e0e14',
          500: '#0a0a0f',
          600: '#08080c',
          700: '#060609',
          800: '#040406',
          900: '#020203',
          950: '#010102',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'system-ui', 'sans-serif'],
      },
      animation: {
        'pulse-neon': 'pulse-neon 2s ease-in-out infinite',
        'float': 'float 3s ease-in-out infinite',
        'glow': 'glow 2s ease-in-out infinite alternate',
        'slide-up': 'slide-up 0.3s ease-out',
        'slide-down': 'slide-down 0.3s ease-out',
        'fade-in': 'fade-in 0.2s ease-out',
        'spin-slow': 'spin 3s linear infinite',
      },
      keyframes: {
        'pulse-neon': {
          '0%, 100%': { boxShadow: '0 0 5px #bb86fc, 0 0 10px #bb86fc, 0 0 15px #bb86fc' },
          '50%': { boxShadow: '0 0 10px #ff6ec7, 0 0 20px #ff6ec7, 0 0 30px #ff6ec7' },
        },
        'float': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'glow': {
          '0%': { textShadow: '0 0 5px #bb86fc, 0 0 10px #bb86fc' },
          '100%': { textShadow: '0 0 10px #ff6ec7, 0 0 20px #ff6ec7, 0 0 30px #ff6ec7' },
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
      boxShadow: {
        'neon-purple': '0 0 5px #bb86fc, 0 0 10px #bb86fc, 0 0 15px #bb86fc',
        'neon-pink': '0 0 5px #ff6ec7, 0 0 10px #ff6ec7, 0 0 15px #ff6ec7',
        'neon-blue': '0 0 5px #03dac6, 0 0 10px #03dac6, 0 0 15px #03dac6',
        'card': '0 4px 20px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(187, 134, 252, 0.1)',
        'card-hover': '0 8px 30px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(187, 134, 252, 0.3), 0 0 20px rgba(187, 134, 252, 0.1)',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
        'mesh-gradient': 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f0f23 100%)',
      },
    },
  },
  plugins: [],
}