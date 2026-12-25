/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Manuscript inks: indigo writing ink, lapis, verdigris for finished work, rubric red for corrections.
      colors: {
        ink: '#1B2440',
        muted: '#566080',
        desk: '#E9EDF4',
        rule: '#C6CFDF',
        lapis: '#1F4FA8',
        verdigris: '#17705E',
        rubric: '#B3261E',
      },
      fontFamily: {
        sans: ['"Hanken Grotesk Variable"', 'system-ui', 'sans-serif'],
        reading: ['"Literata Variable"', 'Georgia', 'serif'],
        arabic: ['Amiri', '"Noto Naskh Arabic"', 'serif'],
      },
    },
  },
  plugins: [],
}
