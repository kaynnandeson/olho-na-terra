import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        forest: {
          950: "#0a1610",
          900: "#0f2017",
          850: "#14291e",
          800: "#193325",
          700: "#234734",
          600: "#2e5e44",
          500: "#22c55e",
          400: "#4ade80",
        },
      },
    },
  },
  plugins: [],
};

export default config;
