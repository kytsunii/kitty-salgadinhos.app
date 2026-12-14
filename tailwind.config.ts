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
        kitty: {
          bg: "#FAF8F5",
          surface: "#FFFFFF",
          border: "#E8E4DF",
          text: "#1F242D",
          muted: "#5A6577",
        },
      },
    },
  },
  plugins: [],
};

export default config;
