"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { USER } from "@/lib/data";
import { getMe, updateMe, updateNotifications, changePassword, logout, ensureDemoSession, ApiError } from "@/lib/api";

// PATCH /auth/me { name, homeCity, currency, language, travelStyle, pace,
// interests[], totalBudget, bio, avatarUrl, email? } -> { user }.
// PATCH /auth/me/notifications { emailReminders, push, reminderLeadTime
// ("same-day"|"1-day"|"3-days"|"1-week"), tripUpdates, buddyMessages,
// weeklyDigest } -> { user, notifications }.
// The form starts empty of live data and is filled from the API (GET
// /auth/me) when signed in; the seed profile below is only the initial
// shape before the API answers — saving is blocked until it does.
type Profile = {
  name: string; email: string; homeCity: string; currency: string; language: string;
  travelStyle: string; pace: string; interests: string; totalBudget: string; bio: string; avatarUrl: string;
};
type Notifs = {
  emailReminders: boolean; push: boolean; reminderLeadTime: string;
  tripUpdates: boolean; buddyMessages: boolean; weeklyDigest: boolean;
};

const SEED_PROFILE: Profile = {
  name: USER.name, email: USER.email, homeCity: USER.city, currency: USER.currency,
  language: USER.language, travelStyle: USER.style, pace: "Relaxed", interests: "",
  totalBudget: "", bio: "", avatarUrl: "",
};
const SEED_NOTIFS: Notifs = {
  emailReminders: true, push: true, reminderLeadTime: "1-day",
  tripUpdates: true, buddyMessages: true, weeklyDigest: true,
};
const LEAD_TIMES = [
  { value: "same-day", label: "Same day" },
  { value: "1-day", label: "1 day before" },
  { value: "3-days", label: "3 days before" },
  { value: "1-week", label: "1 week before" },
];

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
      <span className="text-sm">{label}</span>
      <input type="checkbox" className="sr-only peer" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span className="w-11 h-6 rounded-full bg-slate-200 peer-checked:bg-roam-navy relative shrink-0 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
    </label>
  );
}

export default function Settings() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>(SEED_PROFILE);
  const [notifs, setNotifs] = useState<Notifs>(SEED_NOTIFS);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingNotifs, setSavingNotifs] = useState(false);
  const [profileMsg, setProfileMsg] = useState("");
  const [notifMsg, setNotifMsg] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState("");

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) { setLoading(false); return; }
        const u = await getMe();
        setProfile({
          name: u.name || "", email: u.email || "", homeCity: u.homeCity || "",
          currency: u.currency || "EUR", language: u.language || "English",
          travelStyle: u.travelStyle || USER.style, pace: u.pace || "Relaxed",
          interests: Array.isArray(u.interests) ? u.interests.join(", ") : "",
          totalBudget: u.totalBudget != null ? String(u.totalBudget) : "",
          bio: u.bio || "", avatarUrl: u.avatarUrl || "",
        });
        const n = u.notifications || {};
        setNotifs({
          emailReminders: n.emailReminders ?? true, push: n.push ?? true,
          reminderLeadTime: n.reminderLeadTime || "1-day",
          tripUpdates: n.tripUpdates ?? true, buddyMessages: n.buddyMessages ?? true,
          weeklyDigest: n.weeklyDigest ?? true,
        });
        setLive(true);
      } catch { /* API down — keep saved profile */ }
      setLoading(false);
    })();
  }, []);

  const set = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setProfile((cur) => ({ ...cur, [k]: e.target.value }));

  async function onSaveProfile() {
    if (!live) { setProfileMsg("Sign in to save your profile — nothing was saved."); return; }
    if (!profile.name.trim()) { setProfileMsg("Name can't be empty."); return; }
    setSavingProfile(true);
    setProfileMsg("");
    try {
      const u = await updateMe({
        name: profile.name.trim(), homeCity: profile.homeCity.trim(),
        currency: profile.currency, language: profile.language,
        travelStyle: profile.travelStyle, pace: profile.pace,
        interests: profile.interests.split(",").map((s) => s.trim()).filter(Boolean),
        totalBudget: profile.totalBudget === "" ? null : Number(profile.totalBudget),
        bio: profile.bio, avatarUrl: profile.avatarUrl.trim() || undefined,
        email: profile.email.trim() || undefined,
      });
      if (u?.name) setProfile((cur) => ({ ...cur, name: u.name }));
      setProfileMsg("Profile saved.");
    } catch (e) {
      setProfileMsg(e instanceof ApiError ? `Couldn't save your profile: ${e.message}` : "Couldn't save your profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function onSaveNotifs() {
    if (!live) { setNotifMsg("Sign in to save notification settings — nothing was saved."); return; }
    setSavingNotifs(true);
    setNotifMsg("");
    try {
      const r = await updateNotifications(notifs);
      if (r?.notifications) {
        const n = r.notifications;
        setNotifs({
          emailReminders: n.emailReminders ?? notifs.emailReminders, push: n.push ?? notifs.push,
          reminderLeadTime: n.reminderLeadTime || notifs.reminderLeadTime,
          tripUpdates: n.tripUpdates ?? notifs.tripUpdates, buddyMessages: n.buddyMessages ?? notifs.buddyMessages,
          weeklyDigest: n.weeklyDigest ?? notifs.weeklyDigest,
        });
      }
      setNotifMsg("Notification preferences saved.");
    } catch (e) {
      setNotifMsg(e instanceof ApiError ? `Couldn't save notifications: ${e.message}` : "Couldn't save notifications.");
    } finally {
      setSavingNotifs(false);
    }
  }

  async function onChangePassword() {
    if (!live) { setPasswordMsg("Sign in to change your password — nothing was changed."); return; }
    if (!currentPassword || !newPassword) { setPasswordMsg("Enter your current password and a new one."); return; }
    if (newPassword.length < 8) { setPasswordMsg("New password must be at least 8 characters."); return; }
    if (newPassword !== confirmPassword) { setPasswordMsg("The new passwords don’t match."); return; }
    if (newPassword === currentPassword) { setPasswordMsg("New password must be different from the current password."); return; }
    setChangingPassword(true);
    setPasswordMsg("");
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMsg("Password changed.");
    } catch (e) {
      setPasswordMsg(e instanceof ApiError ? `Couldn't change your password: ${e.message}` : "Couldn't change your password.");
    } finally {
      setChangingPassword(false);
    }
  }

  function onSignOut() {
    logout();
    router.push("/login");
  }

  const initial = profile.name.trim() ? profile.name.trim()[0].toUpperCase() : "R";

  return (
    <div className="space-y-6 max-w-2xl">
      <div><h1 className="page-title">Profile &amp; Settings</h1><p className="text-roam-muted mt-1">How ROAM talks to you — and what currency it prices things in.</p></div>
      {loading && <p className="text-sm text-roam-muted">Loading your profile…</p>}
      <div className="card p-6 space-y-4">
        <div className="flex items-center gap-4">
          {profile.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.avatarUrl} alt={profile.name} className="w-14 h-14 rounded-full object-cover" />
          ) : (
            <span className="w-14 h-14 rounded-full bg-roam-accent text-white flex items-center justify-center text-xl font-semibold">{initial}</span>
          )}
          <div><p className="font-semibold text-lg">{profile.name}</p><p className="text-sm text-roam-muted">{profile.email} · Travelling since Dec 2026 {live && <span className="pill ml-1">Live profile</span>}</p></div>
        </div>
        <div><label className="label">Name</label><input className="input" value={profile.name} onChange={set("name")} /></div>
        <div><label className="label">Email</label><input type="email" className="input" value={profile.email} onChange={set("email")} /></div>
        <div><label className="label">Home city</label><input className="input" value={profile.homeCity} onChange={set("homeCity")} placeholder="London" /></div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label className="label">Currency</label>
            <select className="input" value={profile.currency} onChange={set("currency")}>
              {["EUR", "GBP", "USD", "PKR", "INR"].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div><label className="label">Language</label>
            <select className="input" value={profile.language} onChange={set("language")}>
              {["English", "Urdu", "French", "Italian", "Spanish", "German"].map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div><label className="label">Travel style</label>
            <select className="input" value={profile.travelStyle} onChange={set("travelStyle")}>
              {["Relaxed", "Balanced", "Packed", "Foodie", "Culture", "Adventure"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="label">Pace</label>
            <select className="input" value={profile.pace} onChange={set("pace")}>
              {["Slow", "Relaxed", "Moderate", "Fast"].map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div><label className="label">Total trip budget (€)</label><input type="number" min="0" className="input" value={profile.totalBudget} onChange={set("totalBudget")} placeholder="800" /><p className="text-xs text-roam-muted mt-1">Whole trip, flights + hotel included.</p></div>
        </div>
        <div><label className="label">Interests (comma-separated)</label><input className="input" value={profile.interests} onChange={set("interests")} placeholder="Food, History, Hiking" /></div>
        <div><label className="label">Bio</label><textarea className="input" rows={3} value={profile.bio} onChange={set("bio")} placeholder="A little about how you like to travel…" /></div>
        <div><label className="label">Avatar URL</label><input className="input" value={profile.avatarUrl} onChange={set("avatarUrl")} placeholder="https://…" /></div>
        {profileMsg && <p className="text-sm bg-emerald-50 rounded-xl p-3">{profileMsg}</p>}
        <button className="btn-primary" disabled={savingProfile} onClick={onSaveProfile}>{savingProfile ? "Saving…" : "Save profile"}</button>
        {!live && <p className="text-xs text-roam-muted">Saving needs the live API — your edits are kept on this page until then.</p>}
      </div>
      <div className="card p-6">
        <h2 className="card-title">Notifications</h2>
        <p className="text-sm text-roam-muted mt-1">Reminders before trips, replies from travel buddies, and AI plan updates.</p>
        <div className="mt-3 divide-y divide-slate-100">
          <Toggle label="Email reminders" checked={notifs.emailReminders} onChange={(v) => setNotifs((c) => ({ ...c, emailReminders: v }))} />
          <Toggle label="Push notifications" checked={notifs.push} onChange={(v) => setNotifs((c) => ({ ...c, push: v }))} />
          <Toggle label="Trip updates" checked={notifs.tripUpdates} onChange={(v) => setNotifs((c) => ({ ...c, tripUpdates: v }))} />
          <Toggle label="Messages from travel buddies" checked={notifs.buddyMessages} onChange={(v) => setNotifs((c) => ({ ...c, buddyMessages: v }))} />
          <Toggle label="Weekly digest email" checked={notifs.weeklyDigest} onChange={(v) => setNotifs((c) => ({ ...c, weeklyDigest: v }))} />
        </div>
        <div className="mt-3"><label className="label">Remind me before a trip</label>
          <select className="input" value={notifs.reminderLeadTime} onChange={(e) => setNotifs((c) => ({ ...c, reminderLeadTime: e.target.value }))}>
            {LEAD_TIMES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        {notifMsg && <p className="text-sm bg-emerald-50 rounded-xl p-3 mt-4">{notifMsg}</p>}
        <button className="btn-primary mt-4" disabled={savingNotifs} onClick={onSaveNotifs}>{savingNotifs ? "Saving…" : "Save notification settings"}</button>
      </div>
      <div className="card p-6">
        <h2 className="card-title">Password &amp; security</h2>
        <p className="text-sm text-roam-muted mt-1">Change the password you sign in with. Passwords must be at least 8 characters.</p>
        <div className="mt-4 space-y-3">
          <div><label className="label">Current password</label><input type="password" className="input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" /></div>
          <div><label className="label">New password</label><input type="password" className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" /></div>
          <div><label className="label">Confirm new password</label><input type="password" className="input" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" /></div>
        </div>
        {passwordMsg && <p className="text-sm bg-emerald-50 rounded-xl p-3 mt-4">{passwordMsg}</p>}
        <button className="btn-primary mt-4" disabled={changingPassword} onClick={onChangePassword}>{changingPassword ? "Changing…" : "Change password"}</button>
        {!live && <p className="text-xs text-roam-muted mt-3">Changing your password needs the live API.</p>}
        <p className="text-sm text-roam-muted mt-3">Signed out on this device only — other sessions stay signed in until their sign-in expires. <Link href="/forgot-password" className="text-roam-accent underline">Forgot your password?</Link></p>
        <button className="mt-4 px-4 py-2 rounded-xl border border-slate-200 text-sm text-roam-muted hover:bg-slate-50" onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  );
}
