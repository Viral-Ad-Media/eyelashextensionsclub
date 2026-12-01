"use server";

import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSettings } from "@/lib/settings";

export type CommentState = { ok?: boolean; error?: string } | null;

/** A visitor's comment. Always stored as "pending" until an admin approves it. */
export async function submitComment(postId: number, _prev: CommentState, f: FormData): Promise<CommentState> {
  // Honeypot: real visitors never see or fill this field.
  if (String(f.get("website") ?? "")) return { ok: true };
  const settings = await getSettings();
  if (!settings.commentsOpen) return { error: "Comments are closed." };
  const name = String(f.get("name") ?? "").trim().slice(0, 80);
  const email = String(f.get("email") ?? "").trim().slice(0, 200);
  const content = String(f.get("comment") ?? "").trim().slice(0, 3000);
  if (!name || !content) return { error: "Please add your name and a comment." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Please enter a valid email (it won't be published)." };
  if ((content.match(/https?:\/\//g) ?? []).length > 2) return { error: "Comments can include at most two links." };
  const [p] = await db
    .select({ id: schema.post.id })
    .from(schema.post)
    .where(and(eq(schema.post.id, postId), eq(schema.post.type, "post"), eq(schema.post.status, "published")));
  if (!p) return { error: "This post isn't accepting comments." };
  await db.insert(schema.comment).values({ postId, authorName: name, authorEmail: email, content });
  return { ok: true };
}
