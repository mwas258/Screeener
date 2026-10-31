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
        slate: {
          200: "#E5E5EA", 300: "#C7C7CC", 400: "#A4A4AA", 500: "#8E8E93", 600: "#6B6B70",
          700: "#4D4D50", 800: "#3F3F42", 850: "#38383B", 900: "#2C2C2E", 950: "#1A1A1A",
        },
      },
    },
  },
  plugins: [],
};
