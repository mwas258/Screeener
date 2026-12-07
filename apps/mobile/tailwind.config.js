/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        background: "#1A1A1A",
        surface: "#2C2C2E",
        surfaceLight: "#3F3F42",
        profit: "#10b981",
        accent: "#FFC107",
        // Neutral charcoal instead of blue-tinted slate, so every existing slate-* class matches the yellow theme.
        slate: { 200: "rgb(var(--s-200) / <alpha-value>)", 300: "rgb(var(--s-300) / <alpha-value>)", 400: "rgb(var(--s-400) / <alpha-value>)", 500: "rgb(var(--s-500) / <alpha-value>)", 600: "rgb(var(--s-600) / <alpha-value>)", 700: "rgb(var(--s-700) / <alpha-value>)", 800: "rgb(var(--s-800) / <alpha-value>)", 850: "rgb(var(--s-850) / <alpha-value>)", 900: "rgb(var(--s-900) / <alpha-value>)", 950: "rgb(var(--s-950) / <alpha-value>)" },
        white: "rgb(var(--c-white) / <alpha-value>)",
      },
    },
  },
  plugins: [],
};
