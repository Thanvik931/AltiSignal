import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        signalCyan: "#00E5FF",
        signalGreen: "#00E676",
        signalYellow: "#FFD600",
        signalRed: "#FF1744",
        darkSurface: "#121820",
        darkBg: "#0A0E14",
        darkBorder: "#2B3848",
      },
    },
  },
  plugins: [],
};

export default config;
