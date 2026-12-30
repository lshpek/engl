/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: [
          "\"Palatino Linotype\"",
          "\"Book Antiqua\"",
          "Palatino",
          "Georgia",
          "serif",
        ],
      },
      colors: {
        surface: {
          canvas: "var(--bg-canvas)",
          well: "var(--bg-well)",
          l1: "var(--bg-l1)",
          l2: "var(--bg-l2)",
          active: "var(--bg-active)",
        },
        ink: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          tertiary: "var(--text-tertiary)",
        },
        brand: {
          primary: "var(--accent-primary)",
          deep: "var(--accent-deep)",
          soft: "var(--accent-soft)",
          success: "var(--status-success)",
          warn: "var(--status-warn)",
          danger: "var(--danger-fg)",
        },
      },
      borderRadius: {
        card: "var(--r-card)",
        control: "var(--r-control)",
      },
    },
  },
  plugins: [],
};
