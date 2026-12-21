import type { Config } from "tailwindcss";

/* Identical theme extension the original admin-2026.html passed to the
   Tailwind Play CDN (tailwind.config = { theme: { extend: ... } }). */
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
      },
      colors: {
        navy: {
          DEFAULT: "#0a2540",
          light: "#13365a",
          dark: "#06182b",
        },
        brand: {
          DEFAULT: "#008ad9",
          light: "#e6f4fc",
          dark: "#006fb0",
        },
        canvas: "#f4f6f9",
      },
    },
  },
  plugins: [],
};

export default config;
