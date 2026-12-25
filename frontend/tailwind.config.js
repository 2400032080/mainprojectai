/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#6D5CE8',
          50: '#F1EFFD',
          100: '#E4E0FB',
          200: '#C9C2F7',
          300: '#A99FF2',
          400: '#8A7CED',
          500: '#6D5CE8',
          600: '#5843D6',
          700: '#4633B0',
          800: '#362A88',
          900: '#261D60',
        },
        secondary: {
          DEFAULT: '#20B8A5',
          50: '#E9FAF7',
          100: '#D0F4EE',
          200: '#A3E9DC',
          300: '#6FD9C7',
          400: '#3FCBB1',
          500: '#20B8A5',
          600: '#179485',
          700: '#127569',
          800: '#0F5C53',
          900: '#0B423C',
        },
        surface: '#F7F8FC',
        ink: '#111827',
        line: '#E9ECF2',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(17,24,39,0.04), 0 4px 16px rgba(17,24,39,0.06)',
        cardHover: '0 2px 4px rgba(17,24,39,0.05), 0 12px 28px rgba(17,24,39,0.10)',
        button: '0 1px 2px rgba(17,24,39,0.08)',
        focus: '0 0 0 3px rgba(109,92,232,0.18)',
      },
      borderRadius: {
        xl2: '1rem',
        xl3: '1.25rem',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.4s ease-out both',
        'fade-in': 'fade-in 0.3s ease-out both',
      },
    },
  },
  plugins: [],
};
