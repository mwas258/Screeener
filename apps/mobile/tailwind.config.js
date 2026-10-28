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
        background: "#080d1a",
        surface: "#0f172a",
        surfaceLight: "#1e293b",
        profit: "#10b981",
        accent: "#38bdf8",
      },
    },
  },
  plugins: [],
};
