/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        roam: { navy: "#172B4D", accent: "#5478A5", bg: "#F7F8FA", muted: "#667085", line: "#E6E8EC" },
      },
      borderRadius: { card: "16px", lgcard: "20px" },
      fontFamily: { sans: ["var(--font-inter)", "Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"] },
      boxShadow: { soft: "0 1px 2px rgba(23,43,77,.06), 0 8px 24px rgba(23,43,77,.06)", card: "0 1px 3px rgba(23,43,77,.08), 0 12px 32px rgba(23,43,77,.08)" },
    },
  },
  plugins: [],
};
