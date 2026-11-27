import typography from '@tailwindcss/typography';

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        claude: {
          cream: '#FAF9F5',
          sand: '#F0EEE6',
          stone: '#E8E6DC',
          border: '#E4E2D8',
          muted: '#73726C',
          subtext: '#5E5D59',
          ink: '#141413',
          obsidian: '#141413',
          surface: '#1D1C1A',
          elevated: '#262522',
          darkBorder: '#2F2E2A',
          darkMuted: '#B0AEA5',
          terracotta: '#D97757',
          terracottaHover: '#C66343',
          blue: '#6A9BCC',
          olive: '#788C5D',
        },
      },
      fontFamily: {
        // Poppins renders Latin/English; Siemreap + Noto Sans Khmer ensure crisp Khmer across Chrome, Safari, Firefox, Edge, iOS & Android
        sans: ['Poppins', 'Siemreap', 'Noto Sans Khmer', 'Khmer OS Siemreap', 'Khmer UI', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Poppins', 'Siemreap', 'Noto Sans Khmer', 'Khmer OS Siemreap', 'system-ui', 'sans-serif'],
        khmer: ['Siemreap', 'Noto Sans Khmer', 'Khmer OS Siemreap', 'Khmer UI', 'Poppins', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'monospace'],
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translate3d(0, 14px, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale3d(0.96, 0.96, 1)' },
          '100%': { opacity: '1', transform: 'scale3d(1, 1, 1)' },
        },
        floatSlow: {
          '0%, 100%': { transform: 'translate3d(0, 0, 0)' },
          '50%': { transform: 'translate3d(0, -8px, 0)' },
        },
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(200%)' },
        },
      },
      animation: {
        'fade-up': 'fadeUp 0.42s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fadeIn 0.25s ease-out both',
        'scale-in': 'scaleIn 0.3s cubic-bezier(0.22, 1, 0.36, 1) both',
        'float-slow': 'floatSlow 6s ease-in-out infinite',
        shimmer: 'shimmer 1.6s infinite linear',
      },
    },
  },
  plugins: [typography],
};
