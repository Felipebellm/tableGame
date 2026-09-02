/**
 * GitHub Primer-inspired placeholder design tokens.
 *
 * This theme currently styles ONLY the login screen and the home/dashboard
 * shell. It is a temporary placeholder and will be replaced with the app's
 * real visual identity in a future iteration. See DESIGN.md at the project
 * root for the full token reference.
 *
 * @type {import('tailwindcss').Config}
 */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: '#ffffff',
          subtle: '#f6f8fa',
        },
        border: {
          DEFAULT: '#d0d7de',
        },
        fg: {
          DEFAULT: '#1f2328',
          muted: '#59636e',
        },
        accent: {
          DEFAULT: '#0969da',
          hover: '#0550ae',
        },
        success: {
          DEFAULT: '#1a7f37',
        },
        danger: {
          DEFAULT: '#d1242f',
        },
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
      },
      borderRadius: {
        DEFAULT: '6px',
      },
      spacing: {
        1: '8px',
        2: '16px',
        3: '24px',
        4: '32px',
        5: '40px',
        6: '48px',
      },
      boxShadow: {
        'btn-hover': '0 1px 0 rgba(31, 35, 40, 0.04)',
      },
      ringColor: {
        accent: 'rgba(9, 105, 218, 0.3)',
      },
    },
  },
  plugins: [],
}
