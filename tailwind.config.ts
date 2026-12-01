import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-poppins)", "var(--font-inter)", "system-ui", "sans-serif"],
      },
      colors: {
        industrial: {
          bg: "#070B14",
          surface: "#0D1322",
          card: "#111A2E",
          elevated: "#18233C",
          border: "#1E2D4A",
          electric: "#2563EB",
          electricLight: "#3B82F6",
          emerald: "#10B981",
          amber: "#F59E0B",
          danger: "#EF4444",
        },
      },
      boxShadow: {
        mes: "0 8px 30px rgba(2, 6, 23, 0.45)",
        glow: "0 0 24px rgba(37, 99, 235, 0.22)",
      },
    },
  },
  plugins: [],
};

export default config;
