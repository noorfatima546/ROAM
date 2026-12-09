"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { resetPassword, ApiError } from "@/lib/api";

// Reset password from a link: /reset-password?token=<token>.
// The token is read from window.location on mount (not useSearchParams,
// which would need a Suspense boundary for static prerendering).
export default function ResetPassword() {
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      setToken(new URLSearchParams(window.location.search).get("token"));
    } catch {
      setToken(null);
    }
  }, []);

  async function onSubmit() {
    setError("");
    if (!token) { setError("This reset link is missing its token — request a new one."); return; }
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (password !== confirm) { setError("The two passwords don’t match."); return; }
    setBusy(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't reset your password — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto">
      <h1 className="page-title">Choose a new password</h1>
      <p className="text-roam-muted mt-1">Your reset link works once and expires after 1 hour.</p>
      <div className="card p-6 mt-6 space-y-4">
        {done ? (
          <div className="space-y-3">
            <p className="text-sm bg-emerald-50 rounded-xl p-3">Your password has been changed. Sign in with your new password.</p>
            <Link href="/login" className="btn-primary block text-center">Sign in</Link>
          </div>
        ) : token === null ? (
          <p className="text-sm bg-red-50 text-red-800 rounded-xl p-3">This reset link is incomplete — it has no token. <Link href="/forgot-password" className="underline">Request a new reset link</Link>.</p>
        ) : (
          <>
            <div><label className="label">New password <span className="text-roam-muted font-normal">(at least 8 characters)</span></label><input type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></div>
            <div><label className="label">Confirm new password</label><input type="password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" onKeyDown={(e) => { if (e.key === "Enter") onSubmit(); }} /></div>
            {error && <p className="text-sm bg-red-50 text-red-800 rounded-xl p-3">{error}</p>}
            <button className="btn-primary w-full" disabled={busy} onClick={onSubmit}>{busy ? "Please wait…" : "Reset password"}</button>
          </>
        )}
      </div>
    </div>
  );
}
