"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { login, register, ApiError } from "@/lib/api";

// Sign in / create account. There was no auth UI before this page existed:
// every page silently signed visitors in as the seeded demo user. Real
// users sign in (or create an account) here; the demo auto-login only runs
// against a localhost API (see ensureDemoSession in lib/api.ts).
export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [homeCity, setHomeCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      if (localStorage.getItem("roam_token")) router.replace("/");
    } catch { /* ignore */ }
  }, [router]);

  async function onSubmit() {
    setError("");
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    if (mode === "register") {
      if (!name.trim()) { setError("Enter your name."); return; }
      if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    }
    setBusy(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
      } else {
        await register({ name: name.trim(), email: email.trim(), password, homeCity: homeCity.trim() || undefined });
      }
      router.push("/");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't sign you in — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto">
      <h1 className="page-title">Welcome to ROAM</h1>
      <p className="text-roam-muted mt-1">A little less planning. Sign in to your trips, or create an account to start planning.</p>
      <div className="card p-6 mt-6 space-y-4">
        <div className="flex gap-2">
          <button className={`flex-1 py-2 rounded-xl text-sm font-semibold ${mode === "login" ? "bg-roam-navy text-white" : "bg-slate-100 text-roam-muted"}`} onClick={() => setMode("login")}>Sign in</button>
          <button className={`flex-1 py-2 rounded-xl text-sm font-semibold ${mode === "register" ? "bg-roam-navy text-white" : "bg-slate-100 text-roam-muted"}`} onClick={() => setMode("register")}>Create account</button>
        </div>
        {mode === "register" && (
          <div><label className="label">Name</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Noor Fatima" autoComplete="name" /></div>
        )}
        <div><label className="label">Email</label><input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></div>
        <div><label className="label">Password {mode === "register" && <span className="text-roam-muted font-normal">(at least 8 characters)</span>}</label><input type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} onKeyDown={(e) => { if (e.key === "Enter") onSubmit(); }} /></div>
        {mode === "register" && (
          <div><label className="label">Home city (optional)</label><input className="input" value={homeCity} onChange={(e) => setHomeCity(e.target.value)} placeholder="London" autoComplete="address-level2" /></div>
        )}
        {error && <p className="text-sm bg-red-50 text-red-800 rounded-xl p-3">{error}</p>}
        <button className="btn-primary w-full" disabled={busy} onClick={onSubmit}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        {mode === "login" && (
          <p className="text-sm text-center"><Link href="/forgot-password" className="text-roam-accent underline">Forgot your password?</Link></p>
        )}
        <p className="text-xs text-roam-muted text-center">By creating an account you agree to use ROAM for planning trips with people you trust. There is no paid plan yet — ROAM is free while it is in early access.</p>
      </div>
    </div>
  );
}
