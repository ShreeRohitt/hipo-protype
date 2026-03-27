/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: '#f5f4f0',
        surface: '#ffffff',
        surface2: '#f8f7f4',
        border: '#e2e0d8',
        border2: '#d0cec5',
        txt: '#1a1a18',
        txt2: '#5a5955',
        txt3: '#8a8880',
        purple: { DEFAULT: '#534AB7', light: '#EEEDFE', dark: '#3C3489' },
        teal: { DEFAULT: '#0F6E56', light: '#E1F5EE', dark: '#085041' },
        amber: { DEFAULT: '#BA7517', light: '#FAEEDA', dark: '#854F0B' },
        coral: { DEFAULT: '#993C1D', light: '#FAECE7', dark: '#712B13' },
        red: { DEFAULT: '#A32D2D', light: '#FCEBEB', dark: '#791F1F' },
        green: { DEFAULT: '#3B6D11', light: '#EAF3DE' },
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        r: '10px',
        'r-lg': '14px',
      },
      boxShadow: {
        card: '0 1px 4px rgba(0,0,0,.08)',
        modal: '0 4px 24px rgba(0,0,0,.1)',
      },
    },
  },
  plugins: [],
}
