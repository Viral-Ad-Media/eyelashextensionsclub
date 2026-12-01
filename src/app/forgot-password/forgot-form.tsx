"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function ForgotForm() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email"));
    const res = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password/" });
    setBusy(false);
    if (res.error) setError(res.error.message ?? "Something went wrong. Try again in a minute.");
    else setSent(true);
  }

  if (sent) {
    return (
      <p role="status" className="mt-6 rounded-lg border border-sand bg-white p-3 text-sm">
        If that email belongs to an editor account, a reset link is on its way. Check your inbox (and spam folder). The link works for one hour.
      </p>
    );
  }
  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-4">
      <label className="block text-sm font-medium">
        Email
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="mt-1 w-full rounded-lg border border-sand bg-white px-3 py-2 focus:border-gold focus:outline-none"
        />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className="w-full rounded-full bg-ink py-2.5 font-semibold text-cream disabled:opacity-60">
        {busy ? "Please wait…" : "Get New Password"}
      </button>
    </form>
  );
}
