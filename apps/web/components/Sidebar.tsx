"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const PLAN = [
  { href: "/", label: "Overview" },
  { href: "/trips", label: "My Trips" },
  { href: "/inbox", label: "Travel Inbox" },
  { href: "/places", label: "Saved Places" },
  { href: "/budget", label: "Budget" },
  { href: "/bookings", label: "Bookings" },
  { href: "/reminders", label: "Reminders" },
  { href: "/calendar", label: "Calendar" },
  { href: "/integrations", label: "Integrations" },
];
const CONNECT = [
  { href: "/buddies", label: "Travel Buddies" },
  { href: "/connections", label: "My Connections" },
  { href: "/messages", label: "Messages" },
];

export default function Sidebar() {
  const pathname = usePathname();
  const active = (href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
  return (
    <aside className="fixed left-0 top-0 bottom-0 w-[240px] bg-white border-r border-slate-100 flex flex-col z-10">
      <Link href="/" className="px-6 pt-6 pb-4 flex items-baseline gap-2">
        <span className="text-[22px] font-semibold tracking-tight text-roam-navy">ROAM</span>
        <span className="text-[11px] text-roam-muted">a little less planning</span>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        <p className="eyebrow px-3 mt-2 mb-2">Plan</p>
        {PLAN.map((i) => (
          <Link key={i.href} href={i.href} className={`block px-3 py-2 rounded-xl text-sm ${active(i.href) ? "bg-[#EEF2F7] text-roam-navy font-semibold" : "text-roam-muted hover:bg-slate-50"}`}>{i.label}</Link>
        ))}
        <p className="eyebrow px-3 mt-5 mb-2">Connect</p>
        {CONNECT.map((i) => (
          <Link key={i.href} href={i.href} className={`block px-3 py-2 rounded-xl text-sm ${active(i.href) ? "bg-[#EEF2F7] text-roam-navy font-semibold" : "text-roam-muted hover:bg-slate-50"}`}>{i.label}</Link>
        ))}
      </nav>
      <div className="border-t border-slate-100 p-3 space-y-1">
        <Link href="/settings" className="block px-3 py-2 rounded-xl text-sm text-roam-muted hover:bg-slate-50">Settings</Link>
        <Link href="/settings" className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-50">
          <span className="w-9 h-9 rounded-full bg-roam-accent text-white flex items-center justify-center text-sm font-semibold">N</span>
          <span><span className="block text-sm font-medium text-roam-navy">Noor Fatima</span><span className="block text-xs text-roam-muted">London · EUR</span></span>
        </Link>
      </div>
    </aside>
  );
}
