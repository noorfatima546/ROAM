"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getMe, logout } from "@/lib/api";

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
  const router = useRouter();
  const active = (href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
  // Auth-aware profile block: the sidebar used to hardcode Noor's name for
  // every visitor. Show the signed-in user's name when known, a generic
  // label while loading, and a Sign in link when nobody is signed in.
  const [me, setMe] = useState<{ name: string; homeCity?: string | null; currency?: string | null } | null>(null);
  const [authed, setAuthed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      let hasToken = false;
      try { hasToken = !!localStorage.getItem("roam_token"); } catch { /* ignore */ }
      if (cancelled) return;
      setAuthed(hasToken);
      if (!hasToken) { setMe(null); return; }
      try {
        const u = await getMe();
        if (!cancelled && u) setMe({ name: u.name, homeCity: u.homeCity, currency: u.currency });
      } catch { /* API down — keep the generic label */ }
    };
    refresh();
    window.addEventListener("roam:auth-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("roam:auth-changed", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [pathname]);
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
        {authed ? (
          <>
            <Link href="/settings" className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-50">
              <span className="w-9 h-9 rounded-full bg-roam-accent text-white flex items-center justify-center text-sm font-semibold">{(me?.name || "R").trim()[0]?.toUpperCase() || "R"}</span>
              <span><span className="block text-sm font-medium text-roam-navy">{me?.name || "My profile"}</span><span className="block text-xs text-roam-muted">{me ? `${me.homeCity || ""} · ${me.currency || "EUR"}`.replace(/^ · /, "") : "Signed in"}</span></span>
            </Link>
            <button className="block w-full text-left px-3 py-2 rounded-xl text-sm text-roam-muted hover:bg-slate-50" onClick={() => { logout(); router.push("/login"); }}>Sign out</button>
          </>
        ) : (
          <Link href="/login" className="block px-3 py-2 rounded-xl text-sm font-semibold text-roam-navy hover:bg-slate-50">Sign in</Link>
        )}
      </div>
    </aside>
  );
}
