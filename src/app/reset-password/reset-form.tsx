"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function ResetForm() {
  const params = useSearchParams();
  const token = params.get("token");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token || params.get("error")) {
    return (
      <p role="alert" className="mt-6 text-sm">
        This reset link is invalid or has expired. <Link href="/forgot-password/" className="underline">Request a new one</Link>.
      </p>
    );
  }
  if (done) {
    return (
      <p role="status" className="mt-6 text-sm">
        Your password has been reset. <Link href="/sign-in/" className="underline">Sign in</Link> with the new one.
      </p>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const newPassword = String(f.get("password"));
    if (newPassword !== String(f.get("confirm"))) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    setError(null);
    const res = await authClient.resetPassword({ newPassword, token: token! });
    setBusy(false);
    if (res.error) setError(res.error.message ?? "That link didn't work. Request a new one.");
    else setDone(true);
  }

  const input = "mt-1 w-full rounded-lg border border-sand bg-white px-3 py-2 focus:border-gold focus:outline-none";
  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-4">
      <label className="block text-sm font-medium">
        New password
        <input name="password" type="password" required minLength={12} autoComplete="new-password" className={input} />
        <span className="mt-1 block text-xs text-muted">At least 12 characters.</span>
      </label>
      <label className="block text-sm font-medium">
        Confirm new password
        <input name="confirm" type="password" required minLength={12} autoComplete="new-password" className={input} />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className="w-full rounded-full bg-ink py-2.5 font-semibold text-cream disabled:opacity-60">
        {busy ? "Please wait…" : "Save Password"}
      </button>
    </form>
  );
}
