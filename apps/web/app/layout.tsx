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
        <div className="flex min-h-screen overflow-x-clip">
          <Sidebar />
          {/* Mobile: full-width content under the 56px top bar, above the
              bottom nav. Desktop: 240px sidebar margin as before. */}
          <main className="flex-1 min-w-0 ml-0 lg:ml-[240px] pt-14 lg:pt-0">
            <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-24 lg:pt-8 lg:pb-8">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}
