/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    container: {
      center: true,
      padding: '1rem',
    },
    extend: {
      colors: {
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
          dark: 'var(--primary-dark)',
          soft: 'var(--primary-soft)',
          deep: 'var(--primary-deep)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--accent-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        surface: 'var(--surface)',
        cream: 'var(--cream)',
        gold: 'var(--gold)',
        success: {
          DEFAULT: 'var(--success)',
          soft: 'var(--success-soft)',
          foreground: 'var(--success-foreground)',
        },
        // Status tokens. Note: colours are CSS variables, so opacity modifiers
        // like `bg-danger/20` are NOT generated — use the `soft` variants.
        warning: {
          DEFAULT: 'var(--warning)',
          soft: 'var(--warning-soft)',
          foreground: 'var(--warning-foreground)',
        },
        danger: {
          DEFAULT: 'var(--danger)',
          soft: 'var(--danger-soft)',
          foreground: 'var(--danger-foreground)',
        },
        noshow: {
          DEFAULT: 'var(--noshow)',
          soft: 'var(--noshow-soft)',
          foreground: 'var(--noshow-foreground)',
        },
        neutral: {
          DEFAULT: 'var(--neutral)',
          foreground: 'var(--neutral-foreground)',
        },
        staff: {
          1: 'var(--staff-1)',
          '1-soft': 'var(--staff-1-soft)',
          2: 'var(--staff-2)',
          '2-soft': 'var(--staff-2-soft)',
          3: 'var(--staff-3)',
          '3-soft': 'var(--staff-3-soft)',
          4: 'var(--staff-4)',
          '4-soft': 'var(--staff-4-soft)',
          5: 'var(--staff-5)',
          '5-soft': 'var(--staff-5-soft)',
          6: 'var(--staff-6)',
          '6-soft': 'var(--staff-6-soft)',
        },
        chart: {
          1: 'var(--chart-1)',
          2: 'var(--chart-2)',
          3: 'var(--chart-3)',
          4: 'var(--chart-4)',
          5: 'var(--chart-5)',
        },
      },
      borderRadius: {
        DEFAULT: 'var(--radius)',
        sm: 'calc(var(--radius) * 0.5)',
        md: 'var(--radius)',
        lg: 'calc(var(--radius) * 1.5)',
        xl: 'calc(var(--radius) * 2)',
        '2xl': 'calc(var(--radius) * 2.5)',
        '3xl': 'calc(var(--radius) * 3)',
        full: '9999px',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'sans-serif'],
        display: ['var(--font-display)', 'serif'],
      },
      boxShadow: {
        card: '0 2px 8px rgba(23, 23, 23, 0.06), 0 1px 2px rgba(23, 23, 23, 0.04)',
        'card-hover': '0 8px 32px rgba(23, 23, 23, 0.12), 0 2px 8px rgba(23, 23, 23, 0.06)',
        primary: '0 6px 20px rgba(181, 111, 74, 0.35)',
        'inner-soft': 'inset 0 1px 3px rgba(23, 23, 23, 0.06)',
      },
      transitionTimingFunction: {
        spring: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      animation: {
        'rotate-badge': 'rotateBadge 18s linear infinite',
        'float': 'floatCard 4s ease-in-out infinite',
        'float-alt': 'floatCardAlt 5s ease-in-out infinite',
        'pulse-gold': 'pulseGold 2s ease-in-out infinite',
        'fade-up': 'fadeUp 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'overlay-in': 'overlayIn 0.2s ease-out',
        'drawer-in': 'drawerIn 0.32s cubic-bezier(0.16, 1, 0.3, 1)',
        'sheet-up': 'sheetUp 0.32s cubic-bezier(0.16, 1, 0.3, 1)',
        'modal-in': 'modalIn 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        rotateBadge: {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' },
        },
        floatCard: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        floatCardAlt: {
          '0%, 100%': { transform: 'translateY(-4px)' },
          '50%': { transform: 'translateY(4px)' },
        },
        pulseGold: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
        fadeUp: {
          from: { opacity: '0', transform: 'translateY(24px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        overlayIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        drawerIn: {
          from: { transform: 'translateX(100%)' },
          to: { transform: 'translateX(0)' },
        },
        sheetUp: {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'translateY(0)' },
        },
        modalIn: {
          from: { opacity: '0', transform: 'translateY(8px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
};