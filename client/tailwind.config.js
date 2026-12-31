/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './client/index.html',
    './client/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        cream: '#FAF7F2',
        surface: '#FFFFFF',
        sage: {
          DEFAULT: '#5F8575',
          dark: '#4B6B5E',
          light: '#EBF2EE',
        },
        gold: {
          DEFAULT: '#D4A359',
          dark: '#B8873D',
          light: '#FBF3E4',
        },
        coral: {
          DEFAULT: '#D96B6B',
          dark: '#BD5252',
          light: '#FCECEC',
        },
        slateDark: '#2C3531',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
