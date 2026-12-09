"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { INBOX_ITEMS, coverFor } from "@/lib/data";
import { getInbox, addInbox, deleteInbox, ensureDemoSession, api, ApiError } from "@/lib/api";

// Live inbox items use { id, sourceType, sourceUrl, text, status: "needs-review"|"saved",
// name, city, category, address, cost, notes, photoUrl }. Map them onto the card
// shape; seed data is only shown when the API is unreachable.
type UiItem = {
  id: string; source: string; title: string; category: string;
  status: "Needs review" | "Saved"; detail: string; image: string;
  name: string; city: string; address: string; cost: string; notes: string;
};

const FALLBACK_IMG = "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=800&q=80";

function cap(s?: string | null) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

function mapLiveItem(i: any): UiItem {
  const status = i.status === "saved" ? "Saved" : "Needs review";
  const name = i.name || "";
  const city = i.city || "";
  const title = name || (i.text ? String(i.text).slice(0, 60) : "") || i.sourceUrl || "Untitled find";
  const source = i.sourceType === "link" ? "Pasted link" : i.sourceType === "screenshot" ? "Screenshot" : "Note";
  const detail = i.notes
    || (name ? `${name}${city ? ` · ${city}` : ""}${i.address ? ` — ${i.address}` : ""}${i.cost ? ` · ${i.cost}` : ""}` : "Needs review — fill in the details and confirm.");
  return {
    id: i.id, source, title, category: cap(i.category) || "Place", status,
    detail, image: i.photoUrl || (city ? coverFor(city) : FALLBACK_IMG),
    name, city, address: i.address || "", cost: i.cost || "", notes: i.notes || "",
  };
}

function mapSeedItem(i: (typeof INBOX_ITEMS)[number]): UiItem {
  const [name, city] = i.title.split(" — ");
  return {
    ...i, status: i.status as UiItem["status"],
    name: name || i.title, city: city || "",
    address: "", cost: "", notes: i.detail,
  };
}

const SEED_ITEMS = INBOX_ITEMS.map(mapSeedItem);

export default function Inbox() {
  // Start empty with a loading state — never flash the seed items as if
  // they were the user's inbox. Seed items are only shown, clearly
  // labelled, when the live API cannot be reached (not signed in, or the
  // API is down); anything added while offline is not saved.
  const [items, setItems] = useState<UiItem[]>([]);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", city: "", category: "", address: "", cost: "", notes: "" });
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) {
          setItems(SEED_ITEMS);
          setNotice("You're not signed in, so this is example data — sign in to use your live inbox. Anything you add here won't be saved.");
          return;
        }
        const list = await getInbox();
        setItems(list.map(mapLiveItem));
        setLive(true);
      } catch {
        setItems(SEED_ITEMS);
        setNotice("Couldn't reach the ROAM API — showing example items. Sign in and check your connection; anything you add here won't be saved.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const steps = [
    { n: 1, title: "Drop it in", text: "Paste a link, screenshot or note you found elsewhere — Instagram, a blog, a friend's message." },
    { n: 2, title: "Check it", text: "ROAM AI tries to read the place name, category, address and cost from what you pasted. Instagram links on their own don't include the place name, so you may need to type it yourself. You review and fix anything wrong." },
    { n: 3, title: "Save it", text: "Confirm and it becomes a Saved Place — ready to add to any itinerary." },
  ];

  async function onAdd() {
    const raw = input.trim();
    if (!raw) return;
    // A paste can be a link plus the user's own words ("<instagram link>
    // Roscioli in Rome") — send both, so the AI has something to read.
    // A bare Instagram link carries no place name on its own.
    const urlMatch = raw.match(/https?:\/\/\S+/i);
    const rest = urlMatch ? raw.replace(urlMatch[0], "").trim() : "";
    const body = urlMatch
      ? { sourceType: "link", sourceUrl: urlMatch[0], ...(rest ? { text: rest } : {}) }
      : { sourceType: "note", text: raw };
    setInput("");
    if (!live) {
      setNotice("Not saved — sign in and connect the API first, then add it again.");
      return;
    }
    try {
      const res = await addInbox(body);
      setItems([mapLiveItem(res.item), ...items]);
      setNotice(res.prefilled
        ? `Added — AI recognised “${res.item.name}” in ${res.item.city}. Check it below.`
        : "Added — we couldn't identify this place from the link alone. Fill in the name and city when you check it.");
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't save to the API: ${e.message}` : "Couldn't save to the API.");
    }
  }

  function startEdit(i: UiItem) {
    setEditingId(i.id);
    setForm({ name: i.name, city: i.city, category: i.category, address: i.address, cost: i.cost, notes: i.notes });
  }

  async function onConfirm(i: UiItem) {
    if (!form.name.trim() || !form.city.trim()) {
      setNotice("Name and city are required before confirming — please fill them in.");
      return;
    }
    const overrides = {
      name: form.name.trim(), city: form.city.trim(),
      category: form.category.trim().toLowerCase() || "other",
      address: form.address.trim(), cost: form.cost.trim(), notes: form.notes.trim(),
    };
    setBusyId(i.id);
    if (!live) {
      setNotice("Not saved — sign in and connect the API first, then confirm it again.");
      setBusyId(null);
      return;
    }
    try {
      // confirmInbox() takes no body, so post the field overrides via the
      // generic api helper — the backend accepts them at confirm time.
      const res = await api.post<{ item: any }>(`/inbox/${i.id}/confirm`, overrides);
      setItems(items.map((x) => x.id === i.id ? { ...mapLiveItem(res.item), detail: "Confirmed and saved to Saved Places." } : x));
      setEditingId(null);
      setNotice(`“${overrides.name}” saved to Saved Places.`);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't confirm: ${e.message}` : "Couldn't confirm.");
    } finally {
      setBusyId(null);
    }
  }

  async function onDiscard(i: UiItem) {
    if (!window.confirm(`Discard “${i.title}” from your inbox?`)) return;
    setItems(items.filter((x) => x.id !== i.id));
    if (editingId === i.id) setEditingId(null);
    if (live) {
      try { await deleteInbox(i.id); setNotice("Discarded."); }
      catch (e) { setNotice(e instanceof ApiError ? `Couldn't discard on the server: ${e.message}` : "Couldn't discard on the server."); }
    } else {
      setNotice("Discarded locally.");
    }
  }

  const sorted = [...items].sort((a, b) => (a.status === b.status ? 0 : a.status === "Needs review" ? -1 : 1));

  return (
    <div className="space-y-6">
      <div><h1 className="page-title">Travel Inbox</h1><p className="text-roam-muted mt-1">Everything you find elsewhere, in one place — then into your plans.{live ? "" : " (Showing saved data — start the API for a live inbox.)"}</p></div>
      <div className="grid md:grid-cols-3 gap-4">{steps.map((s) => <div key={s.n} className="card p-5"><span className="w-8 h-8 rounded-full bg-roam-navy text-white flex items-center justify-center font-semibold">{s.n}</span><h3 className="font-semibold mt-3">{s.title}</h3><p className="text-sm text-roam-muted mt-1">{s.text}</p></div>)}</div>
      <div className="card p-5">
        <label className="label">Step 1 — Drop it in</label>
        <div className="flex gap-2"><input className="input min-w-0 flex-1" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") onAdd(); }} placeholder="Paste an Instagram link, or type a note…" /><button className="btn-primary shrink-0" onClick={onAdd}>Add to inbox</button></div>
        <p className="text-xs text-roam-muted mt-2">Tip: an Instagram link alone doesn&apos;t include the place name — paste the link, then type the place name and city after it (e.g. &ldquo;Roscioli in Rome&rdquo;) and AI can fill in the rest. Screenshots can&apos;t be read yet — please type the details.</p>
        {notice && <p className="text-sm text-emerald-700 mt-2">{notice}</p>}
        {!live && !loading && <p className="text-sm mt-2"><Link href="/login" className="font-medium underline">Sign in</Link> to save finds to your live inbox.</p>}
      </div>
      {loading && <div className="card p-8 text-center text-roam-muted">Loading your inbox…</div>}
      <div className="flex gap-2"><span className="pill">Needs review: {items.filter((i) => i.status === "Needs review").length}</span><span className="pill">Saved: {items.filter((i) => i.status === "Saved").length}</span></div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sorted.map((i) => (
          <div key={i.id} className="card overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={i.image} alt={i.title} className="w-full h-36 object-cover" />
            <div className="p-4">
              <div className="flex justify-between gap-2"><h3 className="font-semibold min-w-0">{i.title}</h3><span className={`pill shrink-0 ${i.status === "Saved" ? "!bg-emerald-100 !text-emerald-800" : "!bg-amber-100 !text-amber-800"}`}>{i.status}</span></div>
              <p className="text-xs text-roam-muted mt-1">{i.source} · {i.category}</p>
              <p className="text-sm text-roam-muted mt-2">{i.detail}</p>
              {i.status === "Needs review" ? (
                editingId === i.id ? (
                  <div className="mt-4 space-y-2">
                    <p className="text-sm font-semibold">Step 2 — Check it</p>
                    <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Place name" />
                    <div className="grid grid-cols-2 gap-2">
                      <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City" />
                      <input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Category" />
                    </div>
                    <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Address" />
                    <div className="grid grid-cols-2 gap-2">
                      <input className="input" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} placeholder="Cost, e.g. €5" />
                    </div>
                    <textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Notes" />
                    <div className="flex gap-2">
                      <button className="btn-primary flex-1" disabled={busyId === i.id} onClick={() => onConfirm(i)}>{busyId === i.id ? "Saving…" : "Step 3 → Confirm & save"}</button>
                      <button className="btn-ghost" onClick={() => setEditingId(null)}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2 mt-4">
                    <button className="btn-primary flex-1" onClick={() => startEdit(i)}>Step 2 → Check &amp; confirm</button>
                    <button className="btn-ghost" onClick={() => onDiscard(i)}>Discard</button>
                  </div>
                )
              ) : (
                <p className="text-sm text-emerald-700 mt-4">✓ Saved — add it to an itinerary from <Link href="/places" className="font-medium underline">Saved Places</Link>.</p>
              )}
            </div>
          </div>
        ))}
      </div>
      {!items.length && <div className="card p-8 text-center text-roam-muted">Your inbox is empty — paste a link or a note above to start.</div>}
    </div>
  );
}
