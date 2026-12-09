import "./globals.css";
import type { Metadata } from "next";
import Sidebar from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "ROAM — A little less planning.",
  description: "ROAM is a collaborative, AI-assisted trip-planning web app. A plan, not a reservation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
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
