/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#EEF2F8',
          100: '#D4DFEE',
          200: '#A9BFDD',
          300: '#7D9ECC',
          400: '#4F7AB5',
          500: '#2A5591',
          600: '#1D3E6E',
          700: '#142D52',
          800: '#0F2544',
          900: '#0A1930',
          950: '#06101F',
        },
        gold: {
          50: '#FEF9E7',
          100: '#FDF0C4',
          200: '#FBE089',
          300: '#F8CE4F',
          400: '#F5B82E',
          500: '#E59F10',
          600: '#C4810A',
          700: '#9A620B',
          800: '#7D4E10',
          900: '#684013',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'Noto Nastaliq Urdu', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'Courier New', 'monospace'],
      },
    },
  },
  plugins: [],
};
