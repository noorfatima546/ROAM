"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AddToItineraryModal } from "@/components/PlaceCard";
import { coverFor, NEUTRAL_COVER_URL, type Place, type Trip } from "@/lib/data";
import { cap, dateForDay, mapLiveTrip } from "@/lib/mappers";
import { getInbox, addInbox, deleteInbox, ensureDemoSession, getPlaces, getTrips, addPlaceToItinerary, api, ApiError } from "@/lib/api";

// Live inbox items use { id, sourceType, sourceUrl, text, status: "needs-review"|"saved",
// name, city, category, address, cost, notes, photoUrl }. Nothing is ever
// faked: when signed out or the API is down the list is empty, with a
// Sign in link — seed items are never shown as the user's inbox.
type UiItem = {
  id: string; source: string; sourceHost: string; title: string; category: string;
  status: "Needs review" | "Confirmed by you"; detail: string; image: string;
  name: string; city: string; address: string; cost: string; notes: string;
  placeId: string | null; addedTo: { day: number; time: string; tripId: string; tripTitle: string } | null;
};

// Screenshots are stored as data URLs and the API body limit is 1mb —
// keep uploads small so the save fits (the backend rejects anything over
// ~900 KB of data URL).
const MAX_SCREENSHOT_BYTES = 500_000;

function hostOf(url?: string | null) {
  if (!url) return "";
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

function mapLiveItem(i: any, placeId?: string | null): UiItem {
  const status = i.status === "saved" ? "Confirmed by you" : "Needs review";
  const name = i.name || "";
  const city = i.city || "";
  const title = name || (i.text ? String(i.text).slice(0, 60) : "") || i.sourceUrl || "Untitled find";
  const source = i.sourceType === "link" ? "Pasted link" : i.sourceType === "screenshot" ? "Screenshot" : "Note";
  const detail = name
    ? `AI extracted: ${name}${city ? ` · ${city}` : ""}${i.address ? ` — ${i.address}` : ""}${i.cost ? ` · ${i.cost}` : ""}`
    : (i.notes || "AI couldn't identify a place from this link — add the place name and city below.");
  return {
    id: i.id, source, sourceHost: hostOf(i.sourceUrl), title, category: cap(i.category) || "Place", status,
    detail, image: i.photoUrl || (city ? coverFor(city) : NEUTRAL_COVER_URL),
    name, city, address: i.address || "", cost: i.cost || "", notes: i.notes || "",
    placeId: placeId ?? null, addedTo: null,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Couldn't read that file."));
    r.readAsDataURL(file);
  });
}

type Tab = "link" | "screenshot" | "note";

export default function Inbox() {
  const [items, setItems] = useState<UiItem[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<"signed-out" | "api-down" | null>(null);
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<Tab>("link");
  const [linkInput, setLinkInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [shotDetails, setShotDetails] = useState("");
  const [shotFile, setShotFile] = useState<File | null>(null);
  const [shotPreview, setShotPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", city: "", category: "", address: "", cost: "", notes: "" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addTarget, setAddTarget] = useState<UiItem | null>(null);

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) {
          setLoadError("signed-out");
          return;
        }
        const [list, liveTrips, livePlaces] = await Promise.all([getInbox(), getTrips(), getPlaces()]);
        // Resolve the Saved Place behind each already-confirmed item, so
        // it can be added to an itinerary straight from this page.
        const placeByKey = new Map<string, string>();
        for (const p of livePlaces) placeByKey.set(`${String(p.name).trim().toLowerCase()}|||${String(p.city).trim().toLowerCase()}`, p.id);
        setItems(list.map((i: any) => mapLiveItem(i, i.name && i.city ? placeByKey.get(`${String(i.name).trim().toLowerCase()}|||${String(i.city).trim().toLowerCase()}`) ?? null : null)));
        setTrips(liveTrips.map(mapLiveTrip));
        setLive(true);
      } catch {
        setLoadError("api-down");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const steps = [
    { n: 1, title: "Drop it in", text: "Paste a link, screenshot or note you found elsewhere." },
    { n: 2, title: "Check it", text: "Review what AI found and fix anything wrong." },
    { n: 3, title: "Save it", text: "Confirm and it becomes a Saved Place, ready for any itinerary." },
  ];

  const tabs: { id: Tab; label: string }[] = [
    { id: "link", label: "Paste a link" },
    { id: "screenshot", label: "Upload screenshot" },
    { id: "note", label: "Write a note" },
  ];

  function onShotFile(f: File | null) {
    if (!f) { setShotFile(null); setShotPreview(""); return; }
    if (!f.type.startsWith("image/")) { setNotice("That doesn't look like an image — please pick an image file."); return; }
    if (f.size > MAX_SCREENSHOT_BYTES) { setNotice("That screenshot is too big — please use one under 500 KB."); return; }
    setShotFile(f);
    setNotice("");
    void readFileAsDataUrl(f).then(setShotPreview).catch(() => setNotice("Couldn't read that file."));
  }

  async function onAdd() {
    if (busy) return;
    // Build the body first — the inputs are only cleared after the save
    // succeeds, so a failed or offline add never destroys the paste.
    let body: any = null;
    if (tab === "link") {
      const raw = linkInput.trim();
      if (!raw) return;
      // A paste can be a link plus the user's own words ("<instagram link>
      // Roscioli in Rome") — send both, so the AI has something to read.
      // A bare Instagram link carries no place name on its own.
      const urlMatch = raw.match(/https?:\/\/\S+/i);
      const rest = urlMatch ? raw.replace(urlMatch[0], "").trim() : "";
      body = urlMatch
        ? { sourceType: "link", sourceUrl: urlMatch[0], ...(rest ? { text: rest } : {}) }
        : { sourceType: "note", text: raw };
    } else if (tab === "note") {
      if (!noteInput.trim()) return;
      body = { sourceType: "note", text: noteInput.trim() };
    } else {
      if (!shotFile && !shotDetails.trim()) return;
      // The image itself can't be read by AI — the item is saved with the
      // user's typed details, and the screenshot is only the thumbnail.
      const photoUrl = shotFile ? await readFileAsDataUrl(shotFile) : undefined;
      body = { sourceType: "screenshot", ...(shotDetails.trim() ? { text: shotDetails.trim() } : {}), ...(photoUrl ? { photoUrl } : {}) };
    }
    if (!live) {
      setNotice("Not saved — sign in first, then add it again. Your text is still here.");
      return;
    }
    setBusy(true);
    try {
      const res = await addInbox(body);
      setItems([mapLiveItem(res.item), ...items]);
      if (tab === "link") setLinkInput("");
      if (tab === "note") setNoteInput("");
      if (tab === "screenshot") { setShotFile(null); setShotPreview(""); setShotDetails(""); }
      setNotice(res.prefilled
        ? `Added — AI recognised “${res.item.name}” in ${res.item.city}. Check it below.`
        : tab === "screenshot"
          ? "Added — screenshots can't be read, so fill in the place name and city when you check it."
          : "Added — we couldn't identify this place from the link alone. Fill in the name and city when you check it.");
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't save to the API: ${e.message}` : "Couldn't save to the API. Your text is still here — try again.");
    } finally {
      setBusy(false);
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
      const res = await api.post<{ item: any; place: any }>(`/inbox/${i.id}/confirm`, overrides);
      setItems(items.map((x) => x.id === i.id ? { ...mapLiveItem(res.item, res.place?.id ?? null), detail: "Confirmed and saved to Saved Places." } : x));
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
    // Nothing is removed until the API confirms it — the old version hid
    // the item locally even when the server delete failed.
    if (!live) { setNotice("Sign in to discard this — nothing was discarded."); return; }
    const prev = items;
    setItems(items.filter((x) => x.id !== i.id));
    if (editingId === i.id) setEditingId(null);
    if (addTarget?.id === i.id) setAddTarget(null);
    try { await deleteInbox(i.id); setNotice("Discarded."); }
    catch (e) {
      setItems(prev);
      setNotice(e instanceof ApiError ? `Couldn't discard on the server: ${e.message}` : "Couldn't discard on the server.");
    }
  }

  async function onAddToItinerary(place: Place, tripId: string, day: number, time: string) {
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");
    if (!live) throw new Error("Sign in first — the API isn't connected.");
    try {
      await addPlaceToItinerary(place.id, { tripId, date: dateForDay(trip.startDate, day), time });
      setItems(items.map((x) => x.id === addTarget?.id ? { ...x, addedTo: { day, time, tripId, tripTitle: trip.title } } : x));
      setNotice(`Added “${place.name}” to Day ${day} · ${time} of ${trip.title}.`);
    } catch (e) {
      throw new Error(e instanceof ApiError ? e.message : "Couldn't add to the itinerary.");
    }
  }

  function placeFor(i: UiItem): Place {
    return {
      id: i.placeId || "", name: i.name, city: i.city, category: i.category,
      price: i.cost || "—", rating: 0, image: i.image, address: i.address || undefined, tags: [i.category],
    };
  }

  const sorted = [...items].sort((a, b) => (a.status === b.status ? 0 : a.status === "Needs review" ? -1 : 1));
  const needsReview = items.filter((i) => i.status === "Needs review").length;

  return (
    <div className="space-y-6">
      <div><h1 className="page-title">Travel Inbox</h1><p className="text-roam-muted mt-1">All the &lsquo;we should go here&rsquo; moments, in one place.</p></div>
      <div className="grid md:grid-cols-3 gap-4">{steps.map((s) => <div key={s.n} className="card p-5"><span className="w-8 h-8 rounded-full bg-roam-navy text-white flex items-center justify-center font-semibold">{s.n}</span><h3 className="font-semibold mt-3">{s.title}</h3><p className="text-sm text-roam-muted mt-1">{s.text}</p></div>)}</div>

      <div className="card p-5">
        <div className="flex gap-2 flex-wrap" role="tablist" aria-label="How to add an idea">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={tab === t.id ? "btn-primary !py-2" : "btn-ghost"}>{t.label}</button>
          ))}
        </div>
        <div className="mt-4">
          {tab === "link" && (
            <div className="flex gap-2">
              <input className="input min-w-0 flex-1" value={linkInput} onChange={(e) => setLinkInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") onAdd(); }} placeholder="Paste an Instagram, TikTok, article, or Google Maps link…" />
              <button className="btn-primary shrink-0" disabled={busy} onClick={onAdd}>{busy ? "Saving…" : "+ Save idea"}</button>
            </div>
          )}
          {tab === "note" && (
            <div className="space-y-2">
              <textarea className="input" rows={3} value={noteInput} onChange={(e) => setNoteInput(e.target.value)} placeholder="Write a note — e.g. “That port wine cellar in Gaia Sara mentioned”" />
              <button className="btn-primary" disabled={busy} onClick={onAdd}>{busy ? "Saving…" : "+ Save idea"}</button>
            </div>
          )}
          {tab === "screenshot" && (
            <div className="space-y-2">
              <input className="input" type="file" accept="image/*" onChange={(e) => onShotFile(e.target.files?.[0] ?? null)} />
              {shotPreview && (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={shotPreview} alt="Screenshot preview" className="w-20 h-20 object-cover rounded-lg" />
                  <span className="text-sm text-roam-muted">{shotFile?.name}</span>
                  <button className="btn-ghost !py-1" onClick={() => onShotFile(null)}>Remove</button>
                </div>
              )}
              <input className="input" value={shotDetails} onChange={(e) => setShotDetails(e.target.value)} placeholder="What is it? Place name + city, e.g. Roscioli in Rome" />
              <p className="text-xs text-roam-muted">Screenshots can&apos;t be read by AI — add the place name and city above so it can be saved.</p>
              <button className="btn-primary" disabled={busy || (!shotFile && !shotDetails.trim())} onClick={onAdd}>{busy ? "Saving…" : "+ Save idea"}</button>
            </div>
          )}
        </div>
        <p className="text-xs text-roam-muted mt-3">AI pulls out the useful details. You review what stays.</p>
        {tab === "link" && <p className="text-xs text-roam-muted mt-1">Tip: an Instagram link alone doesn&apos;t include the place name — paste the link, then type the place name and city after it (e.g. &ldquo;Roscioli in Rome&rdquo;) and AI can fill in the rest.</p>}
        {notice && <p className="text-sm text-emerald-700 mt-2">{notice}</p>}
        {!live && !loading && <p className="text-sm mt-2"><Link href="/login" className="font-medium underline">Sign in</Link> to save finds to your live inbox.</p>}
      </div>

      {loading && <div className="card p-8 text-center text-roam-muted">Loading your inbox…</div>}

      {!loading && !live && (
        <div className="card p-8 text-center">
          <h2 className="card-title">Your inbox is empty</h2>
          <p className="text-sm text-roam-muted mt-2">
            {loadError === "api-down"
              ? "We couldn't reach the ROAM API — check your connection and try again."
              : "You're not signed in, so there's nothing to show here yet."}
          </p>
          <p className="text-sm mt-4"><Link href="/login" className="btn-primary">Sign in</Link></p>
        </div>
      )}

      {live && (
        <>
          <p className="text-sm text-roam-muted">All ideas {items.length} · Needs review {needsReview}</p>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sorted.map((i) => (
              <div key={i.id} className="card overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={i.image} alt={i.title} className="w-full h-36 object-cover" />
                <div className="p-4">
                  <div className="flex justify-between gap-2"><h3 className="font-semibold min-w-0">{i.title}</h3><span className={`pill shrink-0 ${i.status === "Confirmed by you" ? "!bg-emerald-100 !text-emerald-800" : "!bg-amber-100 !text-amber-800"}`}>{i.status}</span></div>
                  <p className="text-xs text-roam-muted mt-1">{i.source}{i.sourceHost ? ` · ${i.sourceHost}` : ""} · {i.category}</p>
                  <p className="text-sm text-roam-muted mt-2">{i.detail}</p>
                  {i.status === "Needs review" ? (
                    editingId === i.id ? (
                      <div className="mt-4 space-y-2">
                        <p className="text-sm font-semibold">Check it</p>
                        <label className="label">Place name *</label>
                        <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Place name *" />
                        <div className="grid grid-cols-2 gap-2">
                          <div><label className="label">City *</label><input className="input" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City *" /></div>
                          <div><label className="label">Category</label><input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Category" /></div>
                        </div>
                        <label className="label">Address</label>
                        <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Address" />
                        <label className="label">Estimated cost</label>
                        <input className="input" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} placeholder="Estimated cost, e.g. €5" />
                        <label className="label">Your notes</label>
                        <textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Your notes" />
                        <div className="flex gap-2">
                          <button className="btn-primary flex-1" disabled={busyId === i.id} onClick={() => onConfirm(i)}>{busyId === i.id ? "Saving…" : "Confirm details"}</button>
                          <button className="btn-ghost" onClick={() => setEditingId(null)}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2 mt-4">
                        <button className="btn-primary flex-1" onClick={() => startEdit(i)}>Check &amp; confirm</button>
                        <button className="btn-ghost" onClick={() => onDiscard(i)}>Discard</button>
                      </div>
                    )
                  ) : (
                    <div className="mt-4 space-y-2">
                      {i.addedTo ? (
                        <p className="text-sm text-emerald-700">✓ Added to Day {i.addedTo.day} · {i.addedTo.time} — <Link href={`/trips/${i.addedTo.tripId}`} className="font-medium underline">Open the day plan →</Link></p>
                      ) : i.placeId ? (
                        trips.length ? (
                          <button className="btn-accent w-full" onClick={() => setAddTarget(i)}>Add to itinerary</button>
                        ) : (
                          <p className="text-sm text-roam-muted"><Link href="/trips/new" className="font-medium underline">Create a trip</Link> to add it to an itinerary.</p>
                        )
                      ) : (
                        <p className="text-sm text-emerald-700">✓ Saved — find it in <Link href="/places" className="font-medium underline">Saved Places</Link>.</p>
                      )}
                      <button className="btn-ghost w-full" onClick={() => onDiscard(i)}>Discard</button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          {!items.length && <div className="card p-8 text-center text-roam-muted">Your inbox is empty — paste a link or a note above to start.</div>}
        </>
      )}

      <p className="text-xs text-roam-muted text-center">Confirming saves your details only. Nothing is reserved or booked.</p>

      {addTarget && (
        <AddToItineraryModal
          place={placeFor(addTarget)}
          trips={trips}
          open={addTarget !== null}
          onClose={() => setAddTarget(null)}
          onAddToItinerary={onAddToItinerary}
        />
      )}
    </div>
  );
}
