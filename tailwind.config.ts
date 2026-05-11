import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: ["class"],
  theme: {
    extend: {
      colors: {
        bg: "#0A0F1E",
        panel: "#0F172A",
        panelAlt: "#101A31",
        stroke: "#1E293B",
        muted: "#8AA0BF",
        primary: "#38BDF8",
        success: "#22C55E",
        warning: "#F59E0B",
        danger: "#F97316"
      },
      boxShadow: {
        panel: "0 22px 70px rgba(2, 8, 23, 0.45)"
      },
      backgroundImage: {
        grid: "linear-gradient(rgba(138,160,191,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(138,160,191,0.06) 1px, transparent 1px)"
      },
      fontFamily: {
        sans: ["Segoe UI", "Inter", "system-ui", "sans-serif"]
      }
    },
  },
  plugins: [],
} satisfies Config;

