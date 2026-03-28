/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: '#f4f8fc',
        surface: '#ffffff',
        surface2: '#eef4fb',
        border: '#d8e3f0',
        border2: '#bfd1e4',
        txt: '#132238',
        txt2: '#45617f',
        txt3: '#6f89a6',
        purple: { DEFAULT: '#2563eb', light: '#e8f0ff', dark: '#1d4ed8' },
        teal: { DEFAULT: '#0f766e', light: '#dff7f3', dark: '#115e59' },
        amber: { DEFAULT: '#b7791f', light: '#fff3dd', dark: '#8c6114' },
        coral: { DEFAULT: '#b4532f', light: '#fceee8', dark: '#8c3d20' },
        red: { DEFAULT: '#c24141', light: '#fdecec', dark: '#992b2b' },
        green: { DEFAULT: '#31714b', light: '#e6f4ea' },
      },
      fontFamily: {
        sans: ['"Styrene A Web"', '"Styrene B Web"', 'Aptos', '"Segoe UI"', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        r: '10px',
        'r-lg': '14px',
      },
      boxShadow: {
        card: '0 10px 30px rgba(19, 34, 56, 0.06)',
        modal: '0 24px 60px rgba(19, 34, 56, 0.12)',
      },
    },
  },
  plugins: [],
}
