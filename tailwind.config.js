/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        vino: {
          DEFAULT: "#672d35",
          dark: "#492128",
          light: "#87434a",
        },
        dorado: {
          DEFAULT: "#b98a4a",
          dark: "#946b35",
        },
        oliva: {
          DEFAULT: "#68705a",
          dark: "#4e5543",
        },
        crema: {
          DEFAULT: "#f8f6f0",
          dark: "#eee9dc",
        },
      },
      fontFamily: {
        sans: ["DM Sans", "Segoe UI", "Roboto", "sans-serif"],
        editorial: ["Playfair Display", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
