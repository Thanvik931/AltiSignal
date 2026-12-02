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
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
        headline: ["Space Grotesk", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      colors: {
        signalCyan: "#0ea5e9",
        signalGreen: "#10b981",
        signalYellow: "#f59e0b",
        signalRed: "#ef4444",
        darkSurface: "#181c22",
        darkBg: "#0b0f14",
        darkBorder: "#252b34",
      },
    },
  },
  plugins: [],
};

export default config;
