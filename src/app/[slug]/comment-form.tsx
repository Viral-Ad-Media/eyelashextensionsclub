"use client";

import { useActionState } from "react";
import { submitComment } from "./comment-actions";

export function CommentForm({ postId }: { postId: number }) {
  const [state, action, pending] = useActionState(submitComment.bind(null, postId), null);
  if (state?.ok) {
    return <p role="status" className="mt-6 rounded-xl bg-green-50 px-4 py-3 text-green-800">Thanks! Your comment is awaiting moderation.</p>;
  }
  const input = "mt-1 w-full rounded-lg border border-sand bg-white px-3 py-2 focus:border-gold focus:outline-none";
  return (
    <form action={action} className="mt-6 space-y-4">
      <p className="text-sm text-muted">Your email address will not be published.</p>
      <label className="block text-sm font-medium">
        Comment
        <textarea name="comment" required rows={5} maxLength={3000} className={input} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Name
          <input name="name" required maxLength={80} autoComplete="name" className={input} />
        </label>
        <label className="block text-sm font-medium">
          Email
          <input name="email" type="email" required autoComplete="email" className={input} />
        </label>
      </div>
      <label aria-hidden className="hidden">
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className="rounded-full bg-ink px-6 py-2.5 font-semibold text-cream disabled:opacity-60">
        {pending ? "Posting…" : "Post Comment"}
      </button>
    </form>
  );
}
