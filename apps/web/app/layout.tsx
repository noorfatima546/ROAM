import "./globals.css";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Sidebar from "@/components/Sidebar";

// Inter is the Figma font. It was previously only *named* in CSS/Tailwind
// and never actually loaded, so browsers fell back to system-ui/Segoe UI
// and rendered semibold (600) as heavy/bold. Load only 400/500/600 —
// never 700/800/900 — so no weight heavier than semibold can render.
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ROAM — A little less planning.",
  description: "ROAM is a collaborative, AI-assisted trip-planning web app. A plan, not a reservation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.variable}>
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 min-w-0 ml-[240px]">
            <div className="max-w-[1100px] mx-auto px-6 lg:px-10 py-8">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}
