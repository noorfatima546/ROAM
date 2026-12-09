"use client";
import { useState } from "react";
import Link from "next/link";
import { requestPasswordReset, ApiError } from "@/lib/api";

// Forgot password. The API stores a real single-use reset token, but NO
// email provider is connected yet, so no reset email can actually be
// delivered — this page says that plainly instead of pretending an email
// is on its way. Once Noor connects an email provider (Resend / SendGrid),
// the same endpoint + this page work end to end with no code change.
export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit() {
    setError("");
    if (!email.trim()) { setError("Enter the email you signed up with."); return; }
    setBusy(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't send the reset request — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto">
      <h1 className="page-title">Forgot your password?</h1>
      <p className="text-roam-muted mt-1">Enter the email you signed up with and we’ll send you a link to reset it.</p>
      <div className="card p-6 mt-6 space-y-4">
        <p className="text-sm bg-amber-50 text-amber-900 rounded-xl p-3">
          Email delivery isn’t connected yet, so a reset email can’t actually reach you right now.
          This will start working once an email provider is connected. If you’re signed in, you can
          change your password in <Link href="/settings" className="underline">Settings</Link> instead.
        </p>
        {sent ? (
          <div className="space-y-3">
            <p className="text-sm bg-emerald-50 rounded-xl p-3">If an account exists for <strong>{email}</strong>, a password reset link has been sent. The link expires after 1 hour and can only be used once.</p>
            <p className="text-sm text-center"><Link href="/login" className="text-roam-accent underline">Back to sign in</Link></p>
          </div>
        ) : (
          <>
            <div><label className="label">Email</label><input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" onKeyDown={(e) => { if (e.key === "Enter") onSubmit(); }} /></div>
            {error && <p className="text-sm bg-red-50 text-red-800 rounded-xl p-3">{error}</p>}
            <button className="btn-primary w-full" disabled={busy} onClick={onSubmit}>{busy ? "Please wait…" : "Send reset link"}</button>
            <p className="text-sm text-center"><Link href="/login" className="text-roam-accent underline">Back to sign in</Link></p>
          </>
        )}
      </div>
    </div>
  );
}
