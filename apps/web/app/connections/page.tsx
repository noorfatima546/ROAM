"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getConnections, acceptConnection, declineConnection, ensureDemoSession, ApiError } from "@/lib/api";

// Backend connection: { id, status: "pending" | "accepted" | "declined",
// direction: "incoming" | "outgoing", fromUserId, toTravellerId,
// fromTravellerId, traveller: { id, name, age, homeCity, destination,
// startDate, endDate, matchPercent, interests[], bio, photoUrl },
// createdAt }.
// A connection forms only on mutual interest — the status shown is the
// backend's; accept/decline update it on the server, never locally faked.
// Accept/Decline act only on INCOMING pending requests.
type Conn = {
  id: string; status: string; direction: "incoming" | "outgoing";
  travellerId: string; name: string; match: number;
  dest: string; dates: string; photo: string;
};

const FALLBACK_PHOTO = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80";

function fmtDate(d: string) {
  const dt = new Date(d + "T00:00:00");
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function mapLiveConnection(c: any): Conn {
  const t = c.traveller || {};
  return {
    id: c.id, status: c.status, direction: c.direction === "outgoing" ? "outgoing" : "incoming",
    travellerId: t.id || "",
    name: t.name || "Traveller", match: t.matchPercent ?? 0,
    dest: t.destination || "",
    dates: t.startDate && t.endDate ? `${fmtDate(t.startDate)} – ${fmtDate(t.endDate)}` : "",
    photo: t.photoUrl || FALLBACK_PHOTO,
  };
}

// Seed fallback mirroring the backend seed (Sarah accepted, Marco pending).
// Marco's request is incoming (he asked Noor); Sarah's is an outgoing request Noor sent.
const SEED: Conn[] = [
  { id: "seed-c1", status: "accepted", direction: "outgoing", travellerId: "seed-sarah", name: "Sarah", match: 92, dest: "Rome", dates: "12 Jan 2027 – 17 Jan 2027", photo: FALLBACK_PHOTO },
  { id: "seed-c2", status: "pending", direction: "incoming", travellerId: "seed-marco", name: "Marco", match: 88, dest: "Rome", dates: "14 Mar 2027 – 18 Mar 2027", photo: FALLBACK_PHOTO },
];

function label(status: string) {
  return status === "accepted" ? "Connected" : status === "declined" ? "Declined" : "Pending";
}

export default function Connections() {
  const [items, setItems] = useState<Conn[]>(SEED);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<Record<string, boolean>>({});

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) { setLoading(false); return; }
        const list = await getConnections();
        setItems(list.map(mapLiveConnection));
        setLive(true);
      } catch { /* API down — keep seed data */ }
      setLoading(false);
    })();
  }, []);

  const incoming = items.filter((i) => i.direction === "incoming");
  const outgoing = items.filter((i) => i.direction === "outgoing");

  async function act(id: string, kind: "accept" | "decline") {
    if (!live) { setNotice("The API is unreachable — accept/decline needs the live server. Start the API and try again."); return; }
    setBusy((cur) => ({ ...cur, [id]: true }));
    try {
      await (kind === "accept" ? acceptConnection(id) : declineConnection(id));
      setItems((cur) => cur.map((x) => x.id === id ? { ...x, status: kind === "accept" ? "accepted" : "declined" } : x));
      setNotice(kind === "accept" ? "Connection accepted — messaging is now open." : "Connection declined.");
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't update the connection: ${e.message}` : "Couldn't update the connection.");
    } finally {
      setBusy((cur) => ({ ...cur, [id]: false }));
    }
  }

  function ConnectionCard({ c }: { c: Conn }) {
    const canDecide = c.direction === "incoming" && c.status === "pending";
    return (
      <div className="card p-5 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.photo} alt={c.name} className="w-12 h-12 rounded-full object-cover" />
          <div className="min-w-0"><p className="font-semibold">{c.name} <span className="pill ml-1">{c.match}% match</span></p><p className="text-sm text-roam-muted">{c.dest}{c.dates ? ` · ${c.dates}` : ""} · {label(c.status)}</p></div>
        </div>
        <div className="flex gap-2">
          {canDecide && <><button className="btn-primary !py-2" disabled={!!busy[c.id]} onClick={() => act(c.id, "accept")}>Accept</button><button className="btn-ghost !py-2" disabled={!!busy[c.id]} onClick={() => act(c.id, "decline")}>Decline</button></>}
          {c.status === "pending" && c.direction === "outgoing" && <span className="pill !py-2">Request sent — waiting for them</span>}
          {c.status === "accepted" && <Link href={`/messages?with=${c.travellerId}`} className="btn-primary !py-2">Message</Link>}
          {c.status === "declined" && <span className="pill !py-2">Declined</span>}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div><h1 className="page-title">My Connections</h1><p className="text-roam-muted mt-1">Connections are mutual — both sides have to say yes before messaging opens.{live ? "" : " (Showing saved data — start the API for live connections.)"}</p></div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      {loading && <p className="text-sm text-roam-muted">Loading connections…</p>}
      <section className="space-y-3">
        <h2 className="card-title text-lg">Incoming requests <span className="pill ml-1">{incoming.length}</span></h2>
        <p className="text-sm text-roam-muted -mt-2">Travellers who asked to connect with you — accept or decline each one.</p>
        {incoming.map((c) => <ConnectionCard key={c.id} c={c} />)}
        {!loading && !incoming.length && <p className="text-sm text-roam-muted">No incoming requests.</p>}
      </section>
      <section className="space-y-3">
        <h2 className="card-title text-lg">Outgoing requests <span className="pill ml-1">{outgoing.length}</span></h2>
        <p className="text-sm text-roam-muted -mt-2">Requests you sent — messaging opens once they accept.</p>
        {outgoing.map((c) => <ConnectionCard key={c.id} c={c} />)}
        {!loading && !outgoing.length && <p className="text-sm text-roam-muted">No outgoing requests.</p>}
      </section>
    </div>
  );
}
