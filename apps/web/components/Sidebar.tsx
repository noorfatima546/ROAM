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
// Figma mobile spec (390x844): bottom nav with Home / Trips / Discover /
// Messages / Profile. The full nav stays reachable via the top-bar menu.
const BOTTOM = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/trips", label: "Trips", icon: "trips" },
  { href: "/buddies", label: "Discover", icon: "discover" },
  { href: "/messages", label: "Messages", icon: "messages" },
  { href: "/settings", label: "Profile", icon: "profile" },
] as const;

function BottomIcon({ name }: { name: (typeof BOTTOM)[number]["icon"] }) {
  const common = "w-5 h-5";
  switch (name) {
    case "home":
      return (<svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></svg>);
    case "trips":
      return (<svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" /><path d="M9 4v14M15 6v14" /></svg>);
    case "discover":
      return (<svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" /></svg>);
    case "messages":
      return (<svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5Z" /></svg>);
    case "profile":
      return (<svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5" /></svg>);
  }
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const active = (href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
  const [menuOpen, setMenuOpen] = useState(false);
  // Close the mobile drawer whenever the route changes.
  useEffect(() => { setMenuOpen(false); }, [pathname]);
  // Lock body scroll while the drawer is open.
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);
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

  const navLists = (onNavigate?: () => void) => (
    <>
      <p className="eyebrow px-3 mt-2 mb-2">Plan</p>
      {PLAN.map((i) => (
        <Link key={i.href} href={i.href} onClick={onNavigate} className={`block px-3 py-2 rounded-xl text-sm ${active(i.href) ? "bg-[#EEF2F7] text-roam-navy font-semibold" : "text-roam-muted hover:bg-slate-50"}`}>{i.label}</Link>
      ))}
      <p className="eyebrow px-3 mt-5 mb-2">Connect</p>
      {CONNECT.map((i) => (
        <Link key={i.href} href={i.href} onClick={onNavigate} className={`block px-3 py-2 rounded-xl text-sm ${active(i.href) ? "bg-[#EEF2F7] text-roam-navy font-semibold" : "text-roam-muted hover:bg-slate-50"}`}>{i.label}</Link>
      ))}
    </>
  );
  const profileBlock = (onNavigate?: () => void) => (
    <>
      <Link href="/settings" onClick={onNavigate} className="block px-3 py-2 rounded-xl text-sm text-roam-muted hover:bg-slate-50">Settings</Link>
      {authed ? (
        <>
          <Link href="/settings" onClick={onNavigate} className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-50">
            <span className="w-9 h-9 rounded-full bg-roam-accent text-white flex items-center justify-center text-sm font-semibold">{(me?.name || "R").trim()[0]?.toUpperCase() || "R"}</span>
            <span><span className="block text-sm font-medium text-roam-navy">{me?.name || "My profile"}</span><span className="block text-xs text-roam-muted">{me ? `${me.homeCity || ""} · ${me.currency || "EUR"}`.replace(/^ · /, "") : "Signed in"}</span></span>
          </Link>
          <button className="block w-full text-left px-3 py-2 rounded-xl text-sm text-roam-muted hover:bg-slate-50" onClick={() => { logout(); router.push("/login"); }}>Sign out</button>
        </>
      ) : (
        <Link href="/login" onClick={onNavigate} className="block px-3 py-2 rounded-xl text-sm font-semibold text-roam-navy hover:bg-slate-50">Sign in</Link>
      )}
    </>
  );

  return (
    <>
      {/* Desktop sidebar — 240px, lg and up only. On mobile the nav lives in
          the drawer + bottom nav below, so the sidebar never eats the screen. */}
      <aside className="hidden lg:flex fixed left-0 top-0 bottom-0 w-[240px] bg-white border-r border-slate-100 flex-col z-10">
        <Link href="/" className="px-6 pt-6 pb-4 flex items-baseline gap-2">
          <span className="text-[22px] font-semibold tracking-tight text-roam-navy">ROAM</span>
          <span className="text-[11px] text-roam-muted">a little less planning</span>
        </Link>
        <nav className="flex-1 overflow-y-auto px-3 pb-4">{navLists()}</nav>
        <div className="border-t border-slate-100 p-3 space-y-1">{profileBlock()}</div>
      </aside>

      {/* Mobile top bar — ROAM wordmark + menu button. */}
      <header className="lg:hidden fixed top-0 inset-x-0 z-40 h-14 bg-white border-b border-slate-100 flex items-center justify-between px-4">
        <Link href="/" className="flex items-baseline gap-2">
          <span className="text-[20px] font-semibold tracking-tight text-roam-navy">ROAM</span>
          <span className="text-[11px] text-roam-muted">a little less planning</span>
        </Link>
        <button type="button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="w-11 h-11 rounded-xl flex items-center justify-center text-roam-navy hover:bg-slate-50">
          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
      </header>

      {/* Mobile drawer — full nav, slides in from the left. */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute left-0 top-0 bottom-0 w-[280px] max-w-[85vw] bg-white flex flex-col shadow-card">
            <div className="flex items-center justify-between px-6 pt-5 pb-3">
              <span className="text-[20px] font-semibold tracking-tight text-roam-navy">ROAM</span>
              <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="w-11 h-11 rounded-xl flex items-center justify-center text-roam-navy hover:bg-slate-50">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 pb-4">{navLists(() => setMenuOpen(false))}</nav>
            <div className="border-t border-slate-100 p-3 space-y-1">{profileBlock(() => setMenuOpen(false))}</div>
          </div>
        </div>
      )}

      {/* Mobile bottom nav — Figma spec: Home / Trips / Discover / Messages / Profile. */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-100 pb-[env(safe-area-inset-bottom)]" aria-label="Primary">
        <div className="grid grid-cols-5">
          {BOTTOM.map((i) => (
            <Link key={i.href} href={i.href} aria-current={active(i.href) ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active(i.href) ? "text-roam-navy font-semibold" : "text-roam-muted"}`}>
              <BottomIcon name={i.icon} />
              {i.label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
